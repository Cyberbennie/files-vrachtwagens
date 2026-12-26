// Wales en Noord-Ierland: zet de RSS-feeds van Traffic Wales en TrafficwatchNI om naar dezelfde vorm als de andere landen.
//
// parseWLS(xml, roadworks), parseNIR(xml, roadworks, geoNI) -> records {road, name, p, st, en, hours, kind, ...}
// buildRegio(records, now) -> {files, inc}   wat er nu speelt; draait elke ronde opnieuw op de bewaarde records
//
// - Wales: elk bericht heeft coördinaten en een titel in vakken: "M48 : Both directions : plaats : 20/10/26-31/03/27 2000-0600 : Improvement work : Lane closed".
// - Noord-Ierland: geen coördinaten. De plek komt uit wegnummer, straat en plaats (geo-ni.json, gemaakt met maak-geo.py). Alleen M- en A-wegen;
//   het meeste in de feed gaat over kleine straten. Incidenten zijn vrije tekst en blijven soms weken staan: alleen de laatste 12 uur telt,
//   en berichten die zeggen dat de weg weer open is vallen af.
// - Tijden in de feeds zijn Britse tijd.
const H = 3600e3;
const iso = t => t ? new Date(t).toISOString().replace(/\.\d+Z$/, "Z") : "";
const dist = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const unesc = s => String(s || "").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&nbsp;/g, " ").replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const strip = s => unesc(String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]*>/g, " ")).replace(/[\s\u200b\ufeff]+/g, " ").trim();

// Britse kloktijd -> UTC
const LONDON = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const clock = t => { const p = Object.fromEntries(LONDON.formatToParts(t).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
const uk = (y, m, d, h = 0, min = 0) => { const t = Date.UTC(y, m - 1, d, h, min); return t - (clock(t) - t); };
// valt nu binnen de uren van de dag [van, tot] in minuten? 20:00-06:00 loopt door na middernacht
function inHours(hours, now) {
  if (!hours || hours[0] === hours[1]) return true;
  const d = new Date(clock(now)), m = d.getUTCHours() * 60 + d.getUTCMinutes(), [a, b] = hours;
  return a < b ? m >= a && m < b : m >= a || m < b;
}

function items(xml) {
  if (!/<rss[\s>]/.test(xml) || !/<\/rss>\s*$/.test(xml)) throw new Error("geen (volledige) RSS-feed");
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const get = n => (m[1].match(new RegExp("<" + n + "[^>]*>([\\s\\S]*?)</" + n + ">")) || [])[1] || "";
    return { id: strip(get("guid")), title: strip(get("title")), html: get("description"), text: strip(get("description")), pub: Date.parse(strip(get("pubDate"))) || 0, point: strip(get("georss:point")) };
  });
}
// tijd waarop de feed zelf is gemaakt (alleen Noord-Ierland geeft die)
const feedTime = xml => Date.parse((String(xml).split("<item>")[0].match(/<pubDate>([^<]+)/) || [])[1]) || 0;

// wat is er aan de hand, volgens de Engelse tekst
const CLOSED = /\b(?:road|carriageway|motorway|bridge|tunnel|route|bound|directions?|currently|fully|now|is|remains?|both ways)\s*:?\s*closed\b|\b(?:road|full|total|carriageway|bridge|tunnel|one way) closure\b|(?:^|[:-])\s*closed\b/i;
function kindOf(s, roadworks) {
  const cause = /\b(?:collision|accident|rtc|rta|crash|overturned)\b/i.test(s) ? "Ongeval" : /\bflood/i.test(s) ? "Overstroming" : /\b(?:snow|ice|icy)\b/i.test(s) ? "Sneeuw" : /\bhigh winds?\b|\bstrong winds?\b/i.test(s) ? "Harde wind"
    : /\b(?:landslide|landslip|rockfall)\b/i.test(s) ? "Aardverschuiving" : /\bfire\b/i.test(s) ? "Brand op of bij de weg" : /\bbroken[ -]?down\b|\bbreakdown\b/i.test(s) ? "Gestrand voertuig" : roadworks || /\b(?:road ?works?|maintenance|improvement|resurfacing)\b/i.test(s) ? "Wegwerkzaamheden" : "";
  // alleen dicht voor hoge voertuigen of vrachtwagens
  const lorry = /\bclosed (?:to|for) (?:all )?(?:high[- ]sided|hgvs?|lorries|heavy)|\bhigh[- ]sided vehicles? (?:closed|banned|prohibited|not permitted)|\bno (?:hgvs?|high[- ]sided)\b/i.test(s);
  if (/\bfootpath closure\b|\bfootway clos/i.test(s)) return null;
  if (/\b(?:slip(?: ?road)?|(?:exit|entry) slip)s?\b[^:]{0,40}\bclos(?:ed|ure)\b/i.test(s) && !/\blane/i.test(s)) return { t: "Afsluiting", sub: "Op- of afrit dicht", slip: true, cause, lorry };
  if (lorry || CLOSED.test(s) && !/\blanes? (?:is |are |currently |now )*clos/i.test(s)) return { t: "Afsluiting", sub: "Weg dicht", cause, lorry };
  if (/\blanes? (?:is |are |currently |now |partially )*clos(?:ed|ure)|\blanes? blocked\b/i.test(s)) return { t: "Afsluiting", sub: "Rijstrook dicht", cause, lorry };
  if (roadworks) return null;                                   // werk zonder dichte weg of rijstrook
  if (cause === "Ongeval" || cause === "Gestrand voertuig") return { t: cause, sub: "", cause: "" };
  if (/\b(?:congestion|queues?|queuing|queueing|slow traffic|heavy traffic|(?:long|severe|major|significant|moderate) delays?)\b/i.test(s)) return { t: "File", cause };
  return { t: "Obstakel op de weg", sub: cause || "Verkeersmelding", cause: "" };
}
const CLEAR = /\bre-?opened\b|\bnow clear\b|\b(?:has|have|is|are|now|been)(?: \w+)? cleared\b|\bcleared\b\s*(?:[.(]|$)|\ball lanes (?:are )?(?:now )?open\b/i;

// ---------- Wales ----------
function parseWLS(xml, roadworks) {
  const out = [];
  for (const i of items(xml)) {
    const f = i.title.split(/\s+:\s*|\s*:\s+/).map(x => x.trim()).filter(Boolean), p = i.point.split(/\s+/).map(Number);
    if (p.length !== 2 || !(p[0] > 51 && p[0] < 54 && p[1] > -5.8 && p[1] < -2.3)) continue;
    const road = (f[0].match(/^[AM]\d+(?:\(M\))?/) || [""])[0];
    const when = re => { const m = i.text.match(new RegExp(re + "\\s*:\\s*(\\d+)/(\\d+)/(\\d{4}) (\\d+):(\\d+)", "i")); return m ? uk(+m[3], +m[2], +m[1], +m[4], +m[5]) : 0; };
    const h = i.title.match(/\b([01]\d|2[0-3])([0-5]\d)\s?-\s?([01]\d|2[0-3])([0-5]\d)\b/);
    const k = CLEAR.test(i.title) ? null : kindOf(f.slice(1).join(" : "), roadworks);
    if (!k) continue;
    const dir = f.find(x => /^(?:both directions|(?:north|south|east|west)bound|(?:anti-?)?clockwise)$/i.test(x)) || "", both = /^both/i.test(dir);
    // de plaats staat achter de rijrichting; de rest (datum, soort, reden) staat in de toelichting
    const at = f[f.indexOf(dir) + 1] || "";
    out.push({ ...k, road, name: [at, dir && !both && `(${dir.toLowerCase()})`].filter(Boolean).join(" "), p, st: when("Start time") || i.pub, en: /until further notice/i.test(i.title) ? 0 : when("End(?: date| time)"), hours: h ? [+h[1] * 60 + +h[2], +h[3] * 60 + +h[4]] : null, both, rw: roadworks, det: f.slice(1).join(" · ").slice(0, 400) });
  }
  return out;
}

// ---------- Noord-Ierland ----------
const words = s => String(s || "").toUpperCase().replace(/\bRD\b/g, "ROAD").replace(/\bST\b/g, "STREET").replace(/[^A-Z0-9]+/g, " ").trim();
const nearest = (list, c) => list.reduce((b, p) => !b || dist(p, c) < dist(b, c) ? p : b, null);
// punt op de weg: afrit, anders de straat bij de plaats, anders het stuk weg dat het dichtst bij de plaats ligt (hooguit 8 km)
function placeNIR(geo, road, text, town) {
  const g = geo.roads[road];
  if (!g) return null;
  const j = (text.match(/\b(?:J|JCT|JUNCTION) ?(\d+[A-Z]?)\b/i) || [])[1], t = words(text), jp = j && (geo.junc[road] || {})[j];
  if (jp) return jp;
  // "DROMORE CO DOWN" -> Dromore, "NEWRY KILCOO" -> Kilcoo
  const tw = words(town).replace(/ CO (?:DOWN|ANTRIM|ARMAGH|TYRONE|FERMANAGH|LONDONDERRY|DERRY)$/, ""), c = geo.places[tw] || geo.places[tw.split(" ").pop()] || [];
  const near = (ps, max) => { let b = null; for (const x of c) { const q = nearest(ps, x); if (q && dist(q, x) < max && (!b || dist(q, x) < b[1])) b = [q, dist(q, x)]; } return b && b[0]; };
  const st = Object.keys(g).filter(n => n && (" " + t + " ").includes(" " + words(n) + " ")).sort((a, b) => b.length - a.length)[0];
  if (st) {
    const q = near(g[st], 15000);
    if (q) return q;
    if (!c.length && g[st].every(p => dist(p, g[st][0]) < 5000)) return g[st][Math.floor(g[st].length / 2)];
  }
  return near(Object.values(g).flat(), 8000);
}
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const nice = s => s.toLowerCase().replace(/(^|[^a-z'’])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b([AM])(\d+)\b/gi, (m, a, b) => a.toUpperCase() + b);

function parseNIR(xml, roadworks, geo) {
  const out = [];
  out.noPlace = [];
  for (const i of items(xml)) {
    const m = roadworks ? i.title.match(/^([AM])0*(\d+), ([^,]+), (.+?) - ([^,]+), /) : null;
    // incidenten: het eerste wegnummer in de titel of de tekst
    const n = roadworks ? null : (i.title + " " + i.text).match(/\b([AM])(\d{1,4})\b/);
    if (!m && !n) continue;
    // stukken van een weg hebben soms een eigen nummer: A1002, A2002 en A5002 zijn allemaal de A2
    const road = ((m || n)[1] + (m || n)[2]).replace(/^A[1-9]00(\d)$/, "A$1");
    if (roadworks) {
      const w = i.text.match(/operate from (?:(\d\d):(\d\d) on )?\w{3} (\d+)\w\w (\w{3})\w* (\d{4}) to (?:(\d\d):(\d\d) on )?\w{3} (\d+)\w\w (\w{3})\w* (\d{4})/i);
      const k = kindOf(m[5] + (/footpath closure|footway closure/i.test(i.text) ? " footpath closure" : /SLIP/.test(m[3]) && /^road clos/i.test(m[5]) ? " slip road closure" : ""), true);
      if (!w || !k) continue;                                   // zonder datum ("as follows: 0700-1200") is niet te zeggen of het nu speelt
      const mon = s => MONTHS.indexOf(s.toLowerCase()) + 1, st = uk(+w[5], mon(w[4]), +w[3], +(w[1] || 0), +(w[2] || 0)), en = w[6] ? uk(+w[10], mon(w[9]), +w[8], +w[6], +w[7]) : uk(+w[10], mon(w[9]), +w[8] + 1);
      const jct = road[0] === "M" && (i.text.match(/\bM\d+ (?:north|south|east|west)?\w* ?(?:jct ?)?(\d+) ?(?:-|to) ?\d+\b/i) || [])[1];   // "M1 East 15 - 14"
      const p = placeNIR(geo, road, m[3] + (jct ? " J" + jct : ""), m[4]);
      if (!p) { out.noPlace.push([road, m[3], m[4]].join(" ")); continue; }
      const why = (i.text.match(/Reason: (.+?)(?: Diversion in place| Alternative Route|$)/) || [])[1] || "", via = (i.text.match(/Diversion 1: (.+?)(?: Diversion 2|$)/) || [])[1];
      // werk van dagen of weken met een begin- en eindtijd is dagelijks (meestal 's nachts); een dichte weg tonen we voor de zekerheid de hele periode
      const hours = w[1] && w[6] && en - st > 24 * H && k.sub === "Rijstrook dicht" ? [+w[1] * 60 + +w[2], +w[6] * 60 + +w[7]] : null;
      const dir = (m[3].match(/\((NORTH|SOUTH|EAST|WEST) ?BOUND?/) || [])[1], street = m[3].replace(/\s*\((?:NORTH|SOUTH|EAST|WEST).*$/, "").replace(new RegExp("^" + road + " "), "");
      out.push({ ...k, cause: "Wegwerkzaamheden", road, name: nice(`${street}, ${m[4]}`) + (dir ? ` (${dir.toLowerCase()}bound)` : ""), p, st, en, hours, both: false, rw: true, det: [why, via && "Diversion: " + via].filter(Boolean).join(". ").slice(0, 400) });
    } else {
      const s = i.title + " . " + i.text;
      if (CLEAR.test(s)) continue;
      const k = kindOf(s, false), town = i.title.split(",").pop().trim(), p = placeNIR(geo, road, s, town) || placeNIR(geo, road, s, i.title.split(" - ")[0]);
      if (!p) { out.noPlace.push(i.title); continue; }
      out.push({ ...k, road, name: i.title.replace(/\s+/g, " ").slice(0, 120), p, st: i.pub, en: 0, max: i.pub + 12 * H, hours: null, both: false, rw: false, det: i.text.length > 3 ? i.text.slice(0, 400) : "" });
    }
  }
  return out;
}

// ---------- wat speelt er nu ----------
function buildRegio(records, now) {
  const files = [], inc = [], seen = new Set();
  for (const r of records) {
    // een storing die langer duurt dan gepland blijft in de feed staan; werk stopt op de einddatum
    if (r.st > now + 5 * 60e3 || r.max && r.max < now || r.rw && r.en && r.en <= now || !inHours(r.hours, now)) continue;
    const key = [r.t, r.sub, r.road, r.name].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const st = iso(r.st), en = r.en > now ? iso(r.en) : "";
    if (r.t === "File") files.push({ cc: "GB", road: r.road, name: r.name, delay: 0, len: 0, cs: null, ty: "File", trend: "", st, nd: true, ...(r.cause ? { cause: r.cause } : {}), segs: [{ h: false, p: [r.p, r.p] }] });
    else inc.push({ cc: "GB", road: r.road, name: r.name, t: r.t, sub: r.sub, cause: r.cause === r.sub ? "" : r.cause, com: "", lorry: !!r.lorry, st, en, p: r.p, line: null, both: !!r.both, slip: !!r.slip, ...(r.rw ? { ev: ["Volgens planning"] } : {}), ...(r.det ? { det: r.det } : {}) });
  }
  return { files, inc };
}

module.exports = { parseWLS, parseNIR, buildRegio, feedTime, inHours, uk };
