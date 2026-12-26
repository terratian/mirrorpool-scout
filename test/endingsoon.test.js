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
