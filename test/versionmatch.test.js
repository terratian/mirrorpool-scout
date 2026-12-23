const assert = require("assert"); const { matchVersions: m, verdict } = require("../versionmatch.js");
const c = (set, set_name, n, usd, foil, x = {}) => ({ name: "Misty Rainforest", set, set_name, collector_number: n, prices: { usd, usd_foil: foil }, border_color: "black", frame: "2015", ...x });
const B = { border_color: "borderless" };
// Real versions and prices from Scryfall, Dec 23, 2026
const P = [c("mh2","Modern Horizons 2","250","35.46","43.39"),c("spg","Special Guests","111","54.86","87.40",B),c("spg","Special Guests","116",null,"608.65",B),c("exp","Zendikar Expeditions","25",null,"335.27"),c("zne","Zendikar Rising Expeditions","10","50.97","83.14",B),c("mh2","Modern Horizons 2","438","46.88","62.83",B),c("mh2","Modern Horizons 2","477","38.01","49.49",{frame:"1997"}),c("mm3","Modern Masters 2017","240","37.68","49.32"),c("zen","Zendikar","220","37.56","127.26")];
let r = m(P, "Misty Rainforest 111 Borderless Special Guests Tarkir Dragonstorm MTG NM Nonfoil");
assert(r.exact && r.low === 54.86 && r.label === "Special Guests #111", "Josh's listing"); assert.equal(verdict(54.99, r.low, r.high).kind, "fair");
r = m(P, "Misty Rainforest MTG NM"); assert(!r.exact && r.low === 35.46 && r.high === 54.86); assert.equal(verdict(45, r.low, r.high).kind, "depends"); assert.equal(verdict(80, r.low, r.high).kind, "over"); assert.equal(verdict(20, r.low, r.high).kind, "steal");
r = m(P, "Misty Rainforest - Zendikar Rising Expeditions NM"); assert(r.exact && r.low === 50.97, "longest set name wins");
r = m(P, "Misty Rainforest Modern Horizons 2 250/303 NM"); assert(r.exact && r.low === 35.46);
r = m(P, "Misty Rainforest MH2 Borderless"); assert(r.exact && r.low === 46.88, "set code plus treatment");
r = m(P, "Misty Rainforest MH2 retro frame foil", { foil: true }); assert(r.exact && r.low === 49.49);
r = m(P, "Misty Rainforest MH2"); assert(!r.exact && r.count === 3);
r = m(P, "Misty Rainforest 2017 NM x4"); assert(!r.exact, "a year is not a card number");
r = m(P, "Misty Rainforest", { set: "Special Guests", number: "111" }); assert(r.exact && r.low === 54.86, "item details");
r = m(P, "Misty Rainforest Special Guests #116 non-foil"); assert(r.low === 0, "a foil price is never quoted for a non-foil");
console.log("version match: ok");
