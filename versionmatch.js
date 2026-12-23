// Mirror Pool Scout: which printing of a card is this listing selling?
// One card name can have ten versions at very different prices. This reads the listing's own words (set, number,
// treatment) and keeps only the versions that fit. When more than one is left, the caller gets a price range, not a guess.
(function (root) {
    "use strict";
    const words = (s) => ` ${String(s || "").toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;
    const keep = (list, test) => { const l = list.filter(test); return l.length ? l : null; };

    /** prints: Scryfall cards that share one name. text: title plus any set/number the listing states. */
    function matchVersions(prints, text, opts) {
        const o = opts || {}, foil = Boolean(o.foil), raw = String(text || ""), flat = words(raw);
        const price = (c) => {
            const p = c.prices || {};
            return parseFloat(foil ? (p.usd_foil || p.usd_etched) : p.usd) || 0;
        };
        let left = prints.filter((c) => !c.digital);
        const name = words((left[0] || {}).name);
        const rest = flat.replace(name, " ");
        const num = (c) => String(c.collector_number || "").toLowerCase().replace(/^0+(?=\d)/, "");
        const marked = [...raw.matchAll(/#\s?0*(\d{1,4}[a-z]?)\b/gi)].map((m) => m[1].toLowerCase());
        const slashed = [...raw.matchAll(/\b0*(\d{1,4}[a-z]?)\s?\/\s?\d{2,4}\b/gi)].map((m) => m[1].toLowerCase());
        const bare = [...raw.matchAll(/\b0*(\d{2,4}[a-z]?)\b/gi)].map((m) => m[1].toLowerCase()).filter((n) => !/^(199\d|20[0-3]\d)$/.test(n));
        const stated = [String(o.number || "").toLowerCase().replace(/^#?0*(?=\d)/, "").split("/")[0], ...marked, ...slashed].filter(Boolean);

        // Set: its full name in the words of the listing, or its code written in capitals.
        const setText = o.set ? words(o.set) : rest;
        const inSet = (c) => (words(c.set_name).trim().length > 3 && setText.includes(words(c.set_name))) || new RegExp(`(^|[^A-Za-z0-9])${String(c.set || "zzzz").toUpperCase()}([^A-Za-z0-9]|$)`).test(raw);
        const bySet = keep(left, inSet);
        // "Modern Horizons 2" also contains a shorter set name such as "Modern Horizons": the longest name wins.
        const setHit = bySet && (() => { const n = Math.max(...bySet.map((c) => words(c.set_name).length)); const named = bySet.filter((c) => setText.includes(words(c.set_name))); return named.length ? named.filter((c) => words(c.set_name).length === n) : bySet; })();
        const pool = setHit && setHit.length ? setHit : left;
        const byStated = keep(pool, (c) => stated.includes(num(c)));
        // An unmarked number counts only next to a named set, or when it has three digits or more.
        const byBare = keep(pool, (c) => bare.includes(num(c)) && (setHit || num(c).length >= 3));
        left = byStated || byBare || pool;

        if (left.length > 1) {
            const frame = (c, x) => (c.frame_effects || []).includes(x);
            for (const [said, is] of [
                [/\bborderless\b/i, (c) => c.border_color === "borderless"],
                [/\bshowcase\b/i, (c) => frame(c, "showcase")],
                [/\bextended[ -]?art\b/i, (c) => frame(c, "extendedart")],
                [/\b(retro|old[ -]border)\b/i, (c) => c.frame === "1997"],
                [/\bfull[ -]?art\b/i, (c) => c.full_art]
            ]) if (said.test(raw)) left = keep(left, is) || left;
        }
        const priced = left.filter((c) => price(c) > 0);
        if (!priced.length) return { count: left.length, low: 0, high: 0, card: left[0] || null, label: "" };
        const all = priced.map(price), low = Math.min(...all), high = Math.max(...all);
        // A version with no price could still be the one for sale, so it blocks an exact answer.
        const exact = left.length === 1;
        return { count: left.length, exact, low, high, card: priced[0], label: exact ? `${priced[0].set_name} #${priced[0].collector_number}` : "" };
    }

    /** Verdict for a delivered price. With several versions left it speaks only when every one of them agrees. */
    function verdict(total, low, high) {
        if (total < low * 0.95) return { kind: total <= low * 0.8 ? "steal" : "good", pct: Math.round((1 - total / low) * 100) };
        if (total > high * 1.05) return { kind: "over", pct: Math.round((total / high - 1) * 100) };
        return { kind: high > low * 1.1 ? "depends" : "fair", pct: 0 };
    }

    const api = { matchVersions, verdict };
    root.MPVersions = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
