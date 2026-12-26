const assert = require("assert"); const E = require("../endingsoon.js");
// Copied from a real eBay auction page, Dec 25, 2026
const page = '{"timer":{"endTime":{"_type":"TimerModel","endTime":{"value":"2026-12-29T00:19:35.000Z"}}},"endDate":"2026-12-29T00:19:35.000Z"}';
const end = Date.parse("2026-12-29T00:19:35Z"), min = 60000;
assert.equal(E.endFromText(page), end); assert.equal(E.endFromText("no time here"), null); assert.equal(E.endFromText('"endTime":{"value":"soon"}'), null);
assert.equal(E.ringAt({ endsAt: end, lead: 10 }, end - 60 * min), end - 10 * min);
assert.equal(E.ringAt({ endsAt: end, lead: 10 }, end - 4 * min), end - 4 * min, "late, but still open: ring now");
assert.equal(E.ringAt({ endsAt: end, lead: 10 }, end + 1), null, "over");
assert.equal(E.left(10 * min), "10 minutes"); assert.equal(E.left(30000), "1 minute"); assert.equal(E.left(60 * min), "1 hour"); assert.equal(E.left(125 * min), "2 hours 5 min");
console.log("ending soon: ok");
const e = { title: 'Misty Rainforest, "Special Guests"; NM — Zendikar Rising Expeditions Pokémon é', url: "https://www.ebay.com/itm/111111111111", endsAt: end, lead: 10 };
const f = E.ics("111111111111", e, end - 60 * min), un = f.replace(/\r\n /g, "");
assert(un.includes("DTSTART:20261229T000935Z") && un.includes("DTEND:20261229T001935Z") && un.includes("TRIGGER:PT0S"));
assert(un.includes('Misty Rainforest\\, "Special Guests"\\; NM'), "commas and semicolons are escaped");
assert(f.split("\r\n").every((l) => Buffer.byteLength(l) <= 75) && !/[^\r]\n/.test(f), "short lines, right line ends");
const late = E.entry(e, end - 4 * min); assert.equal(late.start, end - 3 * min, "already inside the window: one minute from now");
assert(E.entry(e, end - 20000).start < end); assert(E.googleUrl(e, end - 60 * min).includes("dates=20261229T000935Z/20261229T001935Z"));
console.log("calendar: ok");
