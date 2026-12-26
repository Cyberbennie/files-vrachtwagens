// Voegt aan elke melding een vaste code en de maten als getal toe, voor de app en de routeplanner.
// De bestaande velden (t, sub, ev, com, cause, maxw) blijven zoals ze zijn: de site gebruikt die.
//   code = soort melding, bv. "road_closed" of "height_limit"; staat los van de Nederlandse tekst
//   max  = grootste maat die er nog door mag: { height, width, length } in meter en { weight } in ton
// Nieuwe soort melding? Zet hem hieronder erbij. Een onbekende soort krijgt "closure_other" of "other".
const SUB = {
  "Weg dicht": "road_closed", "Rijbaan dicht": "carriageway_closed", "Rijstrook dicht": "lane_closed",
  "Op- of afrit dicht": "ramp_closed", "Tunnel dicht": "tunnel_closed",
  "Hoogtebeperking": "height_limit", "Breedtebeperking": "width_limit", "Gewichtsbeperking": "weight_limit",
  "Sneeuwkettingen verplicht": "snow_chains", "Winterverbod mogelijk": "winter_ban_possible",
  "Extra rijverboden mogelijk": "extra_ban_possible", "Doseren vrachtwagens": "truck_metering", "Wegwerkzaamheden": "roadworks"
};
const SOORT = { "Ongeval": "accident", "Gestrand voertuig": "breakdown", "Obstakel op de weg": "obstacle", "File / stilstaand verkeer": "queue", "Afsluiting": "closure_other" };
const FILE = { "Stilstaand verkeer": "stationary", "File": "queue", "Langzaam rijdend verkeer": "slow" };
const MAAT = { height_limit: "height", width_limit: "width", weight_limit: "weight" };
// waarden buiten deze grenzen zijn een lees- of invoerfout en laten we weg
const GRENS = { height: [1.5, 6], width: [1.5, 6], length: [3, 40], weight: [1, 100] };

// "> 5.5 t", "4,38 m", "max. 3,5 t" -> [getal, eenheid]; tekst met iets anders erin telt niet
function maat(s) {
  const m = /^(?:>|max\.?)?\s*(\d+(?:[.,]\d+)?)\s*(t|m)$/.exec(String(s || "").trim());
  return m ? [+m[1].replace(",", "."), m[2]] : null;
}

function codeVan(x) {
  if (x.t !== "Afsluiting") return x.sub === "Spookrijder" ? "wrong_way_driver" : SOORT[x.t] || "other";
  const c = SUB[x.sub] || "closure_other";
  // een dichte op- of afrit of verbindingsweg is geen dichte snelweg
  return x.slip && /^(road|carriageway|tunnel)_closed$/.test(c) ? "ramp_closed" : c;
}

function melding(x) {
  let code = codeVan(x);
  const max = {};
  const zet = (k, v) => { if (v >= GRENS[k][0] && v <= GRENS[k][1]) max[k] = Math.min(v, max[k] || Infinity); };
  const maten = [...(x.ev || []), x.com, x.cause].map(maat).filter(Boolean);
  if (MAAT[code]) {
    const k = MAAT[code];
    for (const [v, e] of maten) if ((e === "t") === (k === "weight")) zet(k, v);
  } else if (x.lorry && x.sub === "Weg dicht") {
    // Spanje: "Weg dicht" met "> 10 m" is een verbod voor voertuigen langer dan 10 m, geen dichte weg
    for (const [v, e] of maten) if (e === "m") zet("length", v);
    if (max.length) code = "length_limit";
  }
  if (x.maxw) zet("width", +String(x.maxw).replace(",", "."));
  return { ...x, code, ...(Object.keys(max).length ? { max } : {}) };
}

function metCodes(out) {
  return { ...out, files: (out.files || []).map(f => ({ ...f, code: FILE[f.ty] || "queue" })), inc: (out.inc || []).map(melding) };
}
module.exports = { metCodes };
