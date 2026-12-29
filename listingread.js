// Mirror Pool Scout: read one shop listing (any site) into facts Scout can check against comps.
// Pure functions, no page code. Given a listing's title, price text and shipping text it says:
//   - what is for sale: single card, or sealed product (which kind, how many packs, which game),
//   - the landed price: item + shipping + tax, and the landed price of one pack,
//   - how that compares with a comp the caller supplies (a card's market price, or the average worth of a pack).
// It never fills in a number the listing doesn't state: an unknown pack count or shipping cost stays unknown.
(function (root) {
    "use strict";
    const num = (s) => parseFloat(String(s).replace(/,/g, ""));
    const flat = (s) => String(s || "").replace(/[\u00a0\u2009\u202f]/g, " ").replace(/\s+/g, " ").trim();

    /** First dollar amount in a piece of text, or null. "$1,249.99" -> 1249.99. "$5 99" (Amazon splits cents) -> 5.99. */
    function money(text) {
        const t = flat(text);
        const m = /\$\s?(\d[\d,]*)(?:\.(\d{1,2}))?(?:\s(\d{2})\b)?/.exec(t);
        if (!m) return null;
        const cents = m[2] != null ? m[2] : (m[3] != null ? m[3] : "0");
        const v = num(m[1]) + num(cents.padEnd(2, "0")) / 100;
        return isFinite(v) ? Math.round(v * 100) / 100 : null;
    }

    /**
     * Shipping as the listing states it.
     * known: a dollar figure (or plain "free") that applies to this item alone.
     * condition: words such as "on orders over $35" or "with Prime": free only if that holds, so it is NOT counted as known.
     */
    function shipping(text) {
        const t = flat(text);
        if (!t) return { known: false, cost: null, condition: "" };
        const free = /\bfree\b[^.;|]{0,40}?\b(delivery|shipping|postage|returns?)\b/i.exec(t);
        const paid = /(?:\+\s*)?\$\s?(\d[\d,]*(?:\.\d{1,2})?)\s*(?:for\s+)?(?:delivery|shipping|postage|s&h)\b/i.exec(t)
            || /\b(?:delivery|shipping|postage)\s*(?:fee|cost|:)?\s*\$\s?(\d[\d,]*(?:\.\d{1,2})?)/i.exec(t);
        if (paid) return { known: true, cost: num(paid[1]), condition: "" };
        if (free && !/returns?/i.test(free[1])) {
            const over = /\b(?:on|for|with)\s+(?:orders?\s+)?(?:over|of|above)\s+\$\s?(\d[\d,]*(?:\.\d{1,2})?)/i.exec(t)
                || /\bover\s+\$\s?(\d[\d,]*(?:\.\d{1,2})?)/i.exec(t)
                || /\bon\s+\$\s?(\d[\d,]*(?:\.\d{1,2})?)\s+(?:of\b|or\s+more\b)/i.exec(t);
            if (over) return { known: false, cost: null, condition: `free on orders over $${num(over[1]).toFixed(2)}`, freeOver: num(over[1]) };
            if (/\bprime\b/i.test(t)) return { known: false, cost: null, condition: "free with Prime" };
            return { known: true, cost: 0, condition: "" };
        }
        return { known: false, cost: null, condition: "" };
    }

    const GAMES = [
        ["magic", /\bmagic\s*:?\s*the\s+gathering\b|\bmtg\b|\bmagic\b/i],
        ["pokemon", /\bpok[eé]mon\b|\bptcg\b/i],
        ["yugioh", /\byu-?gi-?oh!?/i],
        ["lorcana", /\blorcana\b/i],
        ["onepiece", /\bone\s+piece\b/i],
        ["sports", /\b(topps|panini|bowman|upper\s+deck|donruss|prizm|nfl|nba|mlb|nhl)\b/i]
    ];
    const PACK_TYPES = [
        ["collector", /\bcollector(?:'s)?\s+booster/i],
        ["play", /\bplay\s+booster/i],
        ["set", /\bset\s+booster/i],
        ["draft", /\bdraft\s+booster/i],
        ["jumpstart", /\bjumpstart\b/i],
        ["booster", /\bbooster\b/i]
    ];
    // Things that hold packs. The count comes from the title only; these words never supply one.
    const HOLDERS = [
        ["box", /\b(?:booster\s+)?(?:display|box)\b/i],
        ["bundle", /\bbundle\b/i],
        ["etb", /\belite\s+trainer\s+box\b|\betb\b/i],
        ["case", /\bcase\b/i],
        ["tin", /\btin\b/i],
        ["blister", /\bblister\b/i]
    ];
    const NOT_PACKS = /\b(sleeves?|deck\s*box|playmat|binder|toploaders?|dice|storage|portfolio|card\s+game\s+accessor)/i;
    const DECK = /\b(commander|starter|structure|theme|battle|challenger|precon(?:structed)?)\s+deck\b|\bstarter\s+(?:kit|collection)\b/i;

    /** How many packs the title itself states, or null. "30 Packs", "Box of 36", "(12 Boosters)", "3-Pack" of boosters. */
    function packCount(title) {
        const t = flat(title);
        const m = /\b(\d{1,3})\s*(?:x\s*)?(?:play\s+|collector\s+|set\s+|draft\s+|booster\s+)*(?:booster\s+)?packs?\b/i.exec(t)
            || /\b(\d{1,3})\s+(?:play\s+|collector\s+|set\s+|draft\s+)?boosters?\b/i.exec(t)
            || /\b(?:box|display|case)\s+of\s+(\d{1,3})\b/i.exec(t)
            || /\b(\d{1,3})\s*[- ]?(?:ct|count)\b/i.exec(t);
        if (!m) return null;
        const n = parseInt(m[1], 10);
        return n > 0 && n <= 600 ? n : null;
    }

    /**
     * What a title is selling.
     * kind: "sealed" (packs, boxes, bundles), "deck" (a ready-made deck), "accessory", or "single" (assumed one card).
     * packs: stated pack count, 1 for a lone pack, null when the title doesn't say.
     */
    function classify(title) {
        const t = flat(title);
        const game = (GAMES.find(([, re]) => re.test(t)) || [""])[0];
        if (NOT_PACKS.test(t) && !/\bbooster\b/i.test(t)) return { kind: "accessory", game, packType: "", holder: "", packs: null };
        if (DECK.test(t) && !/\bbooster\s+(?:box|display|pack)\b/i.test(t)) return { kind: "deck", game, packType: "", holder: "", packs: null };
        const packType = (PACK_TYPES.find(([, re]) => re.test(t)) || [""])[0];
        const holder = (HOLDERS.find(([, re]) => re.test(t)) || [""])[0];
        const says = /\bpacks?\b/i.test(t) || Boolean(packType);
        if (!says && !holder) return { kind: "single", game, packType: "", holder: "", packs: null };
        if (!says && holder && !/\b(etb|elite\s+trainer|bundle|display)\b/i.test(t)) return { kind: "single", game, packType: "", holder: "", packs: null };
        let packs = packCount(t);
        if (packs == null && !holder && says) packs = 1; // "Collector Booster" or "Booster Pack" with no container is one pack
        return { kind: "sealed", game, packType: packType || "booster", holder: holder || "pack", packs };
    }

    /** Landed price: item + shipping + tax on the item. Unknown shipping leaves landed unknown, and says so. */
    function landed(price, ship, taxPct) {
        const p = Number(price);
        if (!(p > 0)) return { ok: false, total: null, why: "no price" };
        const tax = p * (Number(taxPct) > 0 ? Number(taxPct) : 0) / 100;
        if (!ship || !ship.known) {
            return { ok: false, total: null, atLeast: Math.round((p + tax) * 100) / 100, why: ship && ship.condition ? `shipping ${ship.condition}` : "shipping not shown" };
        }
        return { ok: true, total: Math.round((p + ship.cost + tax) * 100) / 100, item: p, ship: ship.cost, tax: Math.round(tax * 100) / 100, why: "" };
    }

    /** Read one listing. opts.taxPct: the buyer's sales tax, 0 when not set. opts.qty: how many of the item are in the cart (default 1). */
    function read(title, priceText, shipText, opts) {
        const o = opts || {};
        const what = classify(title);
        const price = typeof priceText === "number" ? priceText : money(priceText);
        let ship = shipping(shipText);
        // "Free on orders over $35": known once this one item clears the bar by itself.
        if (!ship.known && ship.freeOver && price >= ship.freeOver) ship = { known: true, cost: 0, condition: "" };
        const land = landed(price, ship, o.taxPct);
        const out = { title: flat(title), ...what, price, shipping: ship, landed: land, perPack: null };
        if (what.kind === "sealed" && what.packs > 0) {
            const base = land.ok ? land.total : land.atLeast;
            if (base != null) out.perPack = { price: Math.round((base / what.packs) * 100) / 100, sure: land.ok };
        }
        return out;
    }

    /**
     * Compare a landed price with a comp. comp: one number, or {low, high} when the exact version isn't known.
     * Says nothing firm when the landed price or the comp is missing.
     */
    function compare(total, comp) {
        const low = comp && typeof comp === "object" ? Number(comp.low) : Number(comp);
        const high = comp && typeof comp === "object" ? Number(comp.high) : Number(comp);
        if (!(total > 0) || !(low > 0) || !(high > 0)) return { kind: "unknown", pct: 0 };
        if (total < low * 0.95) return { kind: "under", pct: Math.round((1 - total / low) * 100) };
        if (total > high * 1.05) return { kind: "over", pct: Math.round((total / high - 1) * 100) };
        return { kind: high > low * 1.1 ? "depends" : "fair", pct: 0 };
    }

    /** One plain line for a badge. comp is optional: {low, high, label} for a card, or {perPack, label} for sealed. */
    function line(item, comp) {
        const usd = (n) => "$" + Number(n).toFixed(2);
        if (item.kind === "accessory") return "Not cards: no comp";
        if (item.price == null) return "No price shown";
        const l = item.landed;
        const landTxt = l.ok ? `${usd(l.total)} landed` : `${usd(l.atLeast)} before shipping (${l.why})`;
        if (item.kind === "sealed") {
            const packs = item.packs ? `${item.packs} pack${item.packs === 1 ? "" : "s"}` : "pack count not stated";
            const each = item.perPack ? `, ${usd(item.perPack.price)} a pack${item.perPack.sure ? "" : " before shipping"}` : "";
            let tail = "";
            if (comp && comp.perPack > 0 && item.perPack) {
                const c = compare(item.perPack.price, comp.perPack);
                tail = c.kind === "under" ? `. Cards inside average ${usd(comp.perPack)} a pack: ${c.pct}% under`
                    : c.kind === "over" ? `. Cards inside average ${usd(comp.perPack)} a pack: you pay ${c.pct}% more`
                    : `. Cards inside average ${usd(comp.perPack)} a pack: about even`;
            }
            return `${landTxt}, ${packs}${each}${tail}`;
        }
        if (comp && comp.low > 0 && l.ok) {
            const c = compare(l.total, comp);
            const mkt = comp.high > comp.low * 1.01 ? `${usd(comp.low)} to ${usd(comp.high)}` : usd(comp.low);
            if (c.kind === "under") return `${landTxt}: ${c.pct}% under market (${mkt})`;
            if (c.kind === "over") return `${landTxt}: ${c.pct}% over market (${mkt})`;
            if (c.kind === "depends") return `${landTxt}: depends on the version (${mkt})`;
            return `${landTxt}: about market (${mkt})`;
        }
        return landTxt;
    }

    const api = { money, shipping, packCount, classify, landed, read, compare, line };
    root.MPListing = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
