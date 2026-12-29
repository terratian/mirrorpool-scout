const assert = require("assert");
const L = require("../listingread.js");
// Titles are written in the style shops use. They are examples, not copied from a live page.

// money
assert.strictEqual(L.money("$149.99"), 149.99);
assert.strictEqual(L.money("$1,249.00"), 1249);
assert.strictEqual(L.money("$5 99"), 5.99, "cents shown as a separate number");
assert.strictEqual(L.money("$12"), 12);
assert.strictEqual(L.money("no price here"), null);

// shipping
assert.deepStrictEqual(L.shipping("$6.99 delivery Jan 5 - 8"), { known: true, cost: 6.99, condition: "" });
assert.deepStrictEqual(L.shipping("+ $4.50 shipping"), { known: true, cost: 4.5, condition: "" });
assert.deepStrictEqual(L.shipping("FREE delivery Tue, Jan 5"), { known: true, cost: 0, condition: "" });
let s = L.shipping("FREE delivery Tue, Jan 5 on $35 of items shipped by the store");
assert(!s.known && s.cost === null, "free only over an amount is not counted as free");
s = L.shipping("FREE delivery on orders over $35");
assert(!s.known && s.freeOver === 35 && s.condition === "free on orders over $35.00");
s = L.shipping("FREE delivery with Prime");
assert(!s.known && s.condition === "free with Prime");
assert(!L.shipping("FREE Returns").known, "free returns says nothing about shipping");
assert(!L.shipping("").known);

// what is for sale
let c = L.classify("Magic: The Gathering Lorwyn Eclipsed Play Booster Box - 30 Packs (420 Magic Cards)");
assert.deepStrictEqual(c, { kind: "sealed", game: "magic", packType: "play", holder: "box", packs: 30 });
c = L.classify("Magic The Gathering Secrets of Strixhaven Collector Booster | 15 Magic Cards");
assert(c.kind === "sealed" && c.packType === "collector" && c.packs === 1, "a lone booster is one pack; 15 cards is not 15 packs");
c = L.classify("Magic: The Gathering Star Trek Collector Booster Box");
assert(c.kind === "sealed" && c.holder === "box" && c.packs === null, "no count stated means no count");
c = L.classify("Pokemon TCG: Mega Evolution Elite Trainer Box");
assert(c.kind === "sealed" && c.game === "pokemon" && c.holder === "box" && c.packs === null);
c = L.classify("Pokemon TCG Mega Evolution Booster Display Box of 36");
assert(c.kind === "sealed" && c.packs === 36);
c = L.classify("Magic: The Gathering The Hobbit Bundle - 9 Play Boosters, 30 Lands");
assert(c.kind === "sealed" && c.holder === "bundle" && c.packs === 9 && c.packType === "play");
c = L.classify("3 Pack Lot Magic Marvel Super Heroes Play Booster Packs");
assert(c.kind === "sealed" && c.packs === 3);
c = L.classify("Magic: The Gathering Reality Fracture Commander Deck");
assert.strictEqual(c.kind, "deck");
c = L.classify("Ultra Pro Deck Box for Magic Cards, 100+ sleeves");
assert.strictEqual(c.kind, "accessory");
c = L.classify("Misty Rainforest 111 Borderless Special Guests MTG NM");
assert(c.kind === "single" && c.game === "magic");
c = L.classify("2026 Topps Chrome Football Hobby Box 12 Packs");
assert(c.kind === "sealed" && c.game === "sports" && c.packs === 12);

// landed price
let r = L.read("Magic: The Gathering Lorwyn Eclipsed Play Booster Box - 30 Packs", "$149.99", "FREE delivery Tue, Jan 5");
assert(r.landed.ok && r.landed.total === 149.99 && r.perPack.price === 5 && r.perPack.sure);
r = L.read("Magic: The Gathering Lorwyn Eclipsed Play Booster Box - 30 Packs", "$139.99", "$10.00 delivery", { taxPct: 7 });
assert.strictEqual(r.landed.total, 159.79, "item + shipping + 7% tax on the item");
assert.strictEqual(r.perPack.price, 5.33);
r = L.read("Magic Collector Booster", "$24.99", "");
assert(!r.landed.ok && r.landed.atLeast === 24.99 && r.landed.why === "shipping not shown" && r.perPack.price === 24.99 && !r.perPack.sure);
r = L.read("Magic Collector Booster", "$24.99", "FREE delivery on orders over $35");
assert(!r.landed.ok && r.landed.why === "shipping free on orders over $35.00", "one $24.99 item doesn't reach $35");
r = L.read("Magic Play Booster Box 30 Packs", "$149.99", "FREE delivery on orders over $35");
assert(r.landed.ok && r.landed.total === 149.99, "one item over the bar ships free");

// compare with a comp
assert.deepStrictEqual(L.compare(40, { low: 50, high: 50 }), { kind: "under", pct: 20 });
assert.deepStrictEqual(L.compare(60, 50), { kind: "over", pct: 20 });
assert.strictEqual(L.compare(50.5, 50).kind, "fair");
assert.strictEqual(L.compare(45, { low: 35.46, high: 54.86 }).kind, "depends");
assert.strictEqual(L.compare(null, 50).kind, "unknown");
assert.strictEqual(L.compare(50, 0).kind, "unknown", "no comp, no verdict");

// the line a person reads
r = L.read("Magic: The Gathering Lorwyn Eclipsed Play Booster Box - 30 Packs", "$149.99", "FREE delivery Tue, Jan 5");
assert.strictEqual(L.line(r), "$149.99 landed, 30 packs, $5.00 a pack");
assert.strictEqual(L.line(r, { perPack: 5.24 }), "$149.99 landed, 30 packs, $5.00 a pack. Cards inside average $5.24 a pack: about even");
r = L.read("Magic: The Gathering Star Trek Collector Booster Box", "$289.99", "$6.99 delivery");
assert.strictEqual(L.line(r), "$296.98 landed, pack count not stated");
r = L.read("Misty Rainforest 111 Borderless Special Guests MTG NM", "$39.99", "$4.99 delivery");
assert.strictEqual(L.line(r, { low: 54.86, high: 54.86 }), "$44.98 landed: 18% under market ($54.86)");
r = L.read("Misty Rainforest MTG NM", "$45.00", "FREE delivery");
assert.strictEqual(L.line(r, { low: 35.46, high: 54.86 }), "$45.00 landed: depends on the version ($35.46 to $54.86)");
r = L.read("Misty Rainforest MTG NM", "$45.00", "");
assert.strictEqual(L.line(r, { low: 35.46, high: 54.86 }), "$45.00 before shipping (shipping not shown)", "no verdict without a landed price");
assert.strictEqual(L.line(L.read("Ultra Pro Deck Box", "$9.99", "")), "Not cards: no comp");
console.log("listing read: ok");
