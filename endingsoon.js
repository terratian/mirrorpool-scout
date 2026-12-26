// Auction-ending alerts. Shared by the eBay page badge (reads the end time) and the background (sets the timer).
// Everything stays in this browser: mpEnding { [itemNumber]: { title, url, endsAt, lead } }
(function (root) {
    const LEADS = [5, 10, 30, 60];
    // eBay writes the exact end time into its own page data, e.g. "endTime":{"value":"2026-12-29T00:19:35.000Z"
    function endFromText(text) {
        const m = /"endTime"\s*:\s*\{\s*"value"\s*:\s*"(20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)"/.exec(text || "")
            || /"endDate"\s*:\s*\{\s*"value"\s*:\s*"(20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)"/.exec(text || "");
        const t = m ? Date.parse(m[1]) : NaN;
        return Number.isFinite(t) ? t : null;
    }
    // When to ring: null once it's over. If the chosen moment already passed but the auction is still open, ring now.
    function ringAt(e, now) {
        if (!e || !(e.endsAt > now)) return null;
        return Math.max(e.endsAt - e.lead * 60000, now);
    }
    function left(ms) {
        const m = Math.max(1, Math.round(ms / 60000));
        if (m < 60) return m === 1 ? "1 minute" : `${m} minutes`;
        const h = Math.floor(m / 60), r = m % 60, hs = h === 1 ? "1 hour" : `${h} hours`;
        return r ? `${hs} ${r} min` : hs;
    }
    const api = { LEADS, endFromText, ringAt, left };
    if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MPEnding = api;
})(typeof self !== "undefined" ? self : this);
