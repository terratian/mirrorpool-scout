// Mirror Pool Scout: add to the Watchlist by hand, judge a listing's price, and compare real store totals.
(function () {
    "use strict";
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const money = (n) => "$" + (isFinite(n) ? n : 0).toFixed(2);
    const get = (d) => new Promise((r) => chrome.storage.local.get(d, r));
    const set = (o) => new Promise((r) => chrome.storage.local.set(o, r));
    const num = (v) => { const x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; };
    const webLink = (u) => { try { const x = new URL(String(u).trim()); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch (e) { return ""; } };

    // ---------------- Watchlist
    function verdict(delivered, market) {
        if (!(market > 0)) return "No market price found for that name. Check the spelling.";
        const pct = Math.round((1 - delivered / market) * 100);
        const vs = `${money(delivered)} delivered, market is ${money(market)}.`;
        return pct >= 15 ? `Good price: ${pct}% under market. ${vs}` : pct >= 1 ? `A little under market (${pct}%). ${vs}` : pct === 0 ? `Right at market. ${vs}` : `${-pct}% over market. ${vs}`;
    }
    function mountWatch() {
        const grid = $("watchlist-grid");
        if (!grid || $("mp-watch-add")) return;
        const box = document.createElement("div");
        box.className = "card-box"; box.id = "mp-watch-add"; box.style.marginBottom = "16px";
        box.innerHTML = `<div style="font-weight:700;font-size:14px;margin-bottom:4px">Is this listing a good price?</div>
            <div style="font-size:12px;color:#94a3b8;margin-bottom:10px">Type what the listing says. Check it, then keep it here if you want to watch it.</div>
            <div class="mp-flip-grid">
                <label>Card name<input class="mp-field" id="wa-name" maxlength="120" autocomplete="off"></label>
                <label>Price $<input class="mp-field" id="wa-price" type="number" min="0" step="0.01"></label>
                <label>Shipping $<input class="mp-field" id="wa-ship" type="number" min="0" step="0.01" placeholder="0 if free"></label>
                <label>Link (optional)<input class="mp-field" id="wa-url" placeholder="https://www.ebay.com/itm/…" autocomplete="off"></label>
            </div>
            <div class="mp-tools" style="margin-top:10px"><button class="mp-btn go" id="wa-check" type="button">Check the price</button><button class="mp-btn" id="wa-add" type="button">Add to my watchlist</button><button class="mp-btn" id="wa-refresh" type="button">Update all prices</button></div>
            <div id="wa-msg" role="status" style="font-size:13px;color:#cbd5e1;min-height:1.4em"></div>`;
        grid.parentNode.insertBefore(box, grid);
        const say = (t) => { $("wa-msg").textContent = t; };
        const market = async (name) => { const r = await MPScry.fetchPrices([name]); const k = name.toLowerCase().trim(); const p = r.prices[k] || r.prices[k.split(" // ")[0]]; if (!p && r.error) throw new Error(r.error); return p || null; };
        async function look() {
            const name = $("wa-name").value.trim(), price = num($("wa-price").value), ship = num($("wa-ship").value);
            if (!name) { say("Type the card name first."); return null; }
            if (!price) { say("Type the price first."); return null; }
            say("Looking…");
            try { const p = await market(name); say(verdict(price + ship, p ? p.usd : 0)); return { name: p ? p.name : name, price: price + ship, market: p ? p.usd : 0 }; } catch (e) { say("Couldn’t reach the price service. Try again."); return null; }
        }
        $("wa-check").addEventListener("click", look);
        $("wa-add").addEventListener("click", async () => {
            const raw = $("wa-url").value.trim(), url = webLink(raw);
            if (raw && !url) { say("That link doesn’t look right. It should start with https://"); return; }
            const r = await look(); if (!r) return;
            const { watchlist } = await get({ watchlist: [] });
            const rec = { cardName: r.name, url, totalCost: r.price, marketFloor: r.market, addedByHand: true, savedAt: Date.now(), pricedAt: Date.now() };
            await set({ watchlist: [rec, ...(watchlist || []).filter((x) => (url ? x.url !== url : x.url || (x.cardName || x.title) !== r.name))] });
            ["wa-name", "wa-price", "wa-ship", "wa-url"].forEach((id) => { $(id).value = ""; });
            say(`${r.name} is on your watchlist.`);
        });
        $("wa-refresh").addEventListener("click", async () => {
            const { watchlist } = await get({ watchlist: [] });
            if (!watchlist || !watchlist.length) { say("Your watchlist is empty."); return; }
            say("Updating…");
            const r = await MPScry.fetchPrices(watchlist.map((w) => w.cardName || w.title));
            let n = 0;
            const next = watchlist.map((w) => { const p = r.prices[String(w.cardName || w.title || "").toLowerCase().trim()]; if (!p || !(p.usd > 0)) return w; n++; return Object.assign({}, w, { marketFloor: p.usd, pricedAt: Date.now() }); });
            await set({ watchlist: next });
            say(n ? `Updated ${n} of ${watchlist.length}.` : "Couldn’t update the prices. Try again.");
        });
    }

    // ---------------- Compare stores, using the totals the buyer sees in each cart
    const STORES = [["TCGplayer", "https://www.tcgplayer.com/massentry"], ["Card Kingdom", "https://www.cardkingdom.com/builder"], ["CoolStuffInc", "https://www.coolstuffinc.com/"], ["Star City Games", "https://starcitygames.com/"], ["eBay", "https://www.ebay.com/"], ["Another store", ""]];
    async function mountStores() {
        const anchor = $("mp-targets-card");
        if (!anchor || $("mp-stores-card")) return;
        const card = document.createElement("div");
        card.className = "card-box"; card.id = "mp-stores-card"; card.style.marginTop = "20px";
        anchor.insertAdjacentElement("afterend", card);
        const { mpCarts } = await get({ mpCarts: {} });
        const v = mpCarts || {};
        card.innerHTML = `<div style="font-weight:700;font-size:14px;color:var(--accent-teal);margin-bottom:4px">Which store is cheapest?</div>
            <div style="font-size:12px;color:#94a3b8;margin-bottom:10px">Copy your shopping list, paste it into a store’s cart, then type in what that store says. MirrorPool adds it up. It can’t see store prices itself.</div>
            <div style="display:grid;gap:8px">${STORES.map(([n, u], i) => `<div class="mp-store-row"><span>${u ? `<a href="${u}" target="_blank" rel="noopener" style="color:#93c5fd">${n}</a>` : n}</span><label>Cards $<input class="mp-field" data-st="${i}.c" type="number" min="0" step="0.01" value="${esc((v[i] || {}).c || "")}"></label><label>Shipping and tax $<input class="mp-field" data-st="${i}.s" type="number" min="0" step="0.01" value="${esc((v[i] || {}).s || "")}"></label><strong data-tot="${i}"></strong></div>`).join("")}</div>
            <div class="mp-tools" style="margin-top:10px"><button class="mp-btn" id="st-clear" type="button">Clear</button><span id="st-best" role="status" style="font-size:13px;color:#cbd5e1"></span></div>`;
        const st = document.createElement("style");
        st.textContent = ".mp-store-row{display:grid;grid-template-columns:140px 1fr 1fr 90px;gap:10px;align-items:center;font-size:14px}.mp-store-row label{display:flex;gap:6px;align-items:center;color:#94a3b8;font-size:13px}.mp-store-row input{width:100px}@media(max-width:820px){.mp-store-row{grid-template-columns:1fr 1fr;border-bottom:1px solid #1e293b;padding-bottom:8px}}";
        document.head.append(st);
        const add = () => {
            const rows = STORES.map(([n], i) => { const c = num(card.querySelector(`[data-st="${i}.c"]`).value), s = num(card.querySelector(`[data-st="${i}.s"]`).value); return { n, i, c, t: c + s }; });
            const full = rows.filter((r) => r.c > 0).sort((a, b) => a.t - b.t);
            rows.forEach((r) => { card.querySelector(`[data-tot="${r.i}"]`).textContent = r.c ? money(r.t) : ""; });
            $("st-best").textContent = full.length > 1 ? `${full[0].n} is cheapest, by ${money(full[1].t - full[0].t)}.` : full.length ? "Fill in another store to compare." : "";
        };
        card.addEventListener("input", (e) => {
            if (!e.target.dataset.st) return;
            const o = {};
            card.querySelectorAll("[data-st]").forEach((x) => { const [i, k] = x.dataset.st.split("."); if (x.value) (o[i] = o[i] || {})[k] = x.value; });
            set({ mpCarts: o }); add();
        });
        $("st-clear").addEventListener("click", () => { card.querySelectorAll("[data-st]").forEach((x) => { x.value = ""; }); set({ mpCarts: {} }); add(); });
        add();
    }
    const start = () => { mountWatch(); mountStores(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
