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
    // A calendar entry that starts at the moment to be told and finishes when the auction does.
    const stamp = (t) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const clock = (t) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    function entry(e, now) {
        return { start: Math.max(e.endsAt - e.lead * 60000, Math.min(now + 60000, e.endsAt - 60000)), end: e.endsAt, title: `Auction ends ${clock(e.endsAt)}: ${e.title}`, notes: `Added by Mirror Pool Scout. Open the auction: ${e.url}` };
    }
    // .ics, for Apple Calendar and Outlook. Lines are at most 75 bytes, continued with a leading space.
    function fold(line) {
        const enc = new TextEncoder(); let out = "", n = 0;
        for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 74) { out += "\r\n "; n = 1; } out += ch; n += b; }
        return out;
    }
    function ics(item, e, now) {
        const c = entry(e, now), t = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
        return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MirrorPool//Scout//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:auction-${item}@mirrorpool.io`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(c.start)}`, `DTEND:${stamp(c.end)}`, `SUMMARY:${t(c.title)}`, `DESCRIPTION:${t(c.notes)}`, `URL:${e.url}`,
            "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0S", `DESCRIPTION:${t(c.title)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
    }
    function googleUrl(e, now) {
        const c = entry(e, now);
        return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(c.title)}&dates=${stamp(c.start)}/${stamp(c.end)}&details=${encodeURIComponent(c.notes)}`;
    }
    // The two choices, used on the eBay page and in the dashboard.
    function calendarChoices(item, get, style) {
        const box = document.createElement("span");
        const apple = document.createElement("button"), google = document.createElement("a");
        apple.type = "button"; apple.textContent = "Apple or Outlook"; google.textContent = "Google"; google.target = "_blank"; google.rel = "noopener"; google.href = googleUrl(get(), Date.now());
        for (const b of [apple, google]) { b.style.cssText = style; box.append(b); }
        google.addEventListener("click", () => { google.href = googleUrl(get(), Date.now()); });
        apple.addEventListener("click", () => {
            const u = URL.createObjectURL(new Blob([ics(item, get(), Date.now())], { type: "text/calendar" })), a = document.createElement("a");
            a.href = u; a.download = `auction-${item}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
            apple.textContent = "Open the downloaded file";
        });
        return box;
    }
    const api = { LEADS, endFromText, ringAt, left, entry, ics, googleUrl, calendarChoices };
    if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MPEnding = api;
})(typeof self !== "undefined" ? self : this);
