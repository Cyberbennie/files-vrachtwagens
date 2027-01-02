// Draaien met: node --test scripts/codes.test.js
const test = require("node:test");
const assert = require("node:assert");
const { metCodes } = require("./codes.js");
const een = x => { const r = metCodes({ files: [], inc: [{ t: "Afsluiting", sub: "", cause: "", com: "", lorry: false, slip: false, ...x }] }).inc[0]; return [r.code, r.max]; };

test("maten uit elk land worden getallen", () => {
  assert.deepEqual(een({ sub: "Hoogtebeperking", com: "4,38 m", ev: [], lorry: true }), ["height_limit", { height: 4.38 }]);        // CH
  assert.deepEqual(een({ sub: "Breedtebeperking", ev: ["> 3 m"], lorry: true }), ["width_limit", { width: 3 }]);                   // ES
  assert.deepEqual(een({ sub: "Gewichtsbeperking", ev: ["> 5.5 t"], lorry: true }), ["weight_limit", { weight: 5.5 }]);            // ES, FR
  assert.deepEqual(een({ sub: "Gewichtsbeperking", cause: "max. 3,5 t", lorry: true }), ["weight_limit", { weight: 3.5 }]);        // DE
  assert.deepEqual(een({ sub: "Rijbaan dicht", maxw: "2,10" }), ["carriageway_closed", { width: 2.1 }]);                           // DE
});
test("weg dicht voor lange voertuigen is een lengtebeperking", () =>
  assert.deepEqual(een({ sub: "Weg dicht", ev: ["> 10 m"], lorry: true }), ["length_limit", { length: 10 }]));
test("dichte op- of afrit telt niet als dichte weg", () => {
  assert.deepEqual(een({ sub: "Weg dicht", slip: true }), ["ramp_closed", undefined]);
  assert.deepEqual(een({ sub: "Weg dicht" }), ["road_closed", undefined]);
});
test("geen maat bekend of onzin: geen max", () => {
  assert.deepEqual(een({ sub: "Gewichtsbeperking", lorry: true }), ["weight_limit", undefined]);
  assert.deepEqual(een({ sub: "Gewichtsbeperking", cause: "max. 262 t", lorry: true }), ["weight_limit", undefined]);
  assert.deepEqual(een({ sub: "Gewichtsbeperking", com: "4 m", lorry: true }), ["weight_limit", undefined]);
});
test("onbekende soorten breken niets", () => {
  assert.equal(een({ sub: "Iets nieuws" })[0], "closure_other");
  assert.equal(een({ t: "Iets nieuws" })[0], "other");
});
test("bestaande velden blijven gelijk", () => {
  const oud = { gen: "x", files: [{ road: "A1", ty: "File", delay: 60 }], inc: [{ t: "Ongeval", sub: "", p: [1, 2], ev: ["a"] }], parkings: [1], ban: { now: [] } };
  const nieuw = JSON.parse(JSON.stringify(metCodes(oud)));
  for (const x of [...nieuw.files, ...nieuw.inc]) { assert.ok(x.code); delete x.code; delete x.max; }
  assert.deepEqual(nieuw, oud);
});
