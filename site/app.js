{
let D = {gen:'', files:[], inc:[]};
// Gegevens per land: NL uit data-nl.json (NDW), DE uit data-de.json (Autobahn GmbH), BE uit data-be.json (Verkeerscentrum Vlaanderen),
// WAL uit data-wal.json (SPW: alleen vaste gegevens, geen live files; static: true),
// FR uit data-fr.json (Bison Futé: alleen nationale wegen ZONDER tol; met rijverbod-kalender in .ban),
// AT uit data-at.json (ASFINAG: alleen snelwegen A en S; rijverbod in .ban, doseerdag Kufstein in .dose; static: true zolang de sleutels ontbreken)
// LU uit data-lu.json (CITA: snelwegen; files berekend uit meetpunten; rijverbod zon-/feestdag in .ban.fr en .ban.de)
// CH uit data-ch.json (ASTRA: A- en H-wegen; files gemeld en berekend uit meetpunten; nacht- en zondagsverbod > 3,5 t in .ban; static: true zolang de sleutels ontbreken)
// IT uit data-it.json (CCISS: heel Italië; files zonder lengte of vertraging: nd; rijverbod-kalender > 7,5 t in .ban)
// ES uit data-es.json (DGT, SCT Catalonië en Baskenland; rijverboden per weg in .ban.list, altijd verboden in .ban.perm, gevaarlijke stoffen in .ban.adr; hw: false = kleine weg)
// PT uit data-pt.json (alleen vaste gegevens, geen live files; static: true): rijverbod VCI Porto en gevaarlijke stoffen in .ban, in Portugese tijd
// DK uit data-dk.json (Vejdirektoratet: rijkswegen en Kopenhagen; files met een klasse voor de extra reistijd in .dt, bv. "10–30"); geen rijverbod, wel vaste regels in T.dk
// PL uit data-pl.json (GDDKiA: A, S en DK; files vaak zonder minuten: nd, soms wel met lengte; rijverbod > 12 t in .ban)
// CZ uit data-cz.json (static: true, nog geen live files): rijverbod > 7,5 t in .ban
// SE uit data-se.json (Trafikverket: nationaal wegennet; files gemeten of zonder minuten: nd; static: true zolang de sleutel ontbreekt); geen rijverbod, wel vaste regels in T.se
// NO uit data-no.json (Statens vegvesen: hele wegennet; files gemeten per traject); geen rijverbod, wel vaste regels in T.no
// GB uit data-gb.json (Verenigd Koninkrijk: National Highways voor Engeland, met files alleen van matrixborden: dt of nd; Traffic Wales en TrafficwatchNI voor gemelde ongevallen, afsluitingen en werk;
// .reg zegt per landsdeel of er live gegevens zijn, in de volgorde van T.gb.reg); geen rijverbod, wel vaste regels in T.gb
// LT uit data-lt.json (Via Lietuva: meldingen op het hele wegennet; files berekend uit tellers op de A-wegen); geen rijverbod gevonden, wel vaste regels in T.lt
// LV uit data-lv.json (Latvijas Valsts ceļi: meldingen, alleen met sleutels op de server; geen files); geen rijverbod gevonden, wel vaste regels in T.lv (het land; de taal is I18N.lv)
// EE uit data-ee.json (Transpordiamet, Tark Tee: meldingen, alleen met een sleutel op de server; geen files); geen rijverbod gevonden, wel vaste regels in T.ee
// FI uit data-fi.json (Fintraffic, Digitraffic: open, geen sleutel; files berekend uit meetpunten); geen rijverbod, wel vaste regels in T.fi
// SK uit data-sk.json (static: true, nog geen live files): rijverbod > 7,5 t in .ban
// SI uit data-si.json (static: true, nog geen live files): rijverbod > 7,5 t in .ban (next is hier een lijst)
// HU uit data-hu.json (Útinform: meldingen, alleen met een link op de server; files alleen als de bron ze meldt): rijverbod > 7,5 t in .ban, zelfde vorm als SI (w: niet voor internationaal vervoer met Euro 6)
// RO uit data-ro.json (static: true, nog geen live files): rijverbod > 7,5 t per weg in .ban ({r: weg, k, st, en}; dn1 apart), tijden tonen we in Roemeense tijd
// HR uit data-hr.json (static: true, nog geen live files): rijverbod > 7,5 t in .ban ({r: 'KUST' of 'D2', k, st, en}); zelfde tijdzone als NL
// BG uit data-bg.json (static: true, nog geen live files): rijverbod > 12 t in .ban ({k: 'out' of 'in', st, en}; next is null als er nog niets bekend is), tijden tonen we in Bulgaarse tijd
// GR uit data-gr.json: berekende files bij Athene, meldingen van de borden (det = tekst van het bord) en rijverbod > 3,5 t in .ban (zelfde vorm als BG), tijden in Griekse tijd
// RS uit data-rs.json (Putevi Srbije: werk, afsluitingen en verboden, geen files; static: true bij storing); geen algemeen rijverbod (niet officieel bevestigd, dat staat er zo bij), wel vaste regels in T.rs
// IE uit data-ie.json (static: true, geen live bron die we mogen gebruiken); geen algemeen rijverbod (niet officieel bevestigd, dat staat er zo bij), wel vaste regels in T.ie
const SRC = {NL: {url:'data-nl.json', d:null}, DE: {url:'data-de.json', d:null}, BE: {url:'data-be.json', d:null}, WAL: {url:'data-wal.json', d:null}, FR: {url:'data-fr.json', d:null}, AT: {url:'data-at.json', d:null}, LU: {url:'data-lu.json', d:null}, CH: {url:'data-ch.json', d:null}, IT: {url:'data-it.json', d:null}, ES: {url:'data-es.json', d:null}, PT: {url:'data-pt.json', d:null}, DK: {url:'data-dk.json', d:null}, PL: {url:'data-pl.json', d:null}, CZ: {url:'data-cz.json', d:null}, SE: {url:'data-se.json', d:null}, NO: {url:'data-no.json', d:null}, GB: {url:'data-gb.json', d:null}, LT: {url:'data-lt.json', d:null}, LV: {url:'data-lv.json', d:null}, EE: {url:'data-ee.json', d:null}, FI: {url:'data-fi.json', d:null}, SK: {url:'data-sk.json', d:null}, SI: {url:'data-si.json', d:null}, HU: {url:'data-hu.json', d:null}, RO: {url:'data-ro.json', d:null}, HR: {url:'data-hr.json', d:null}, BG: {url:'data-bg.json', d:null}, GR: {url:'data-gr.json', d:null}, RS: {url:'data-rs.json', d:null}, IE: {url:'data-ie.json', d:null}};
// vaste lijsten met vrachtwagenparkings die niet in het land-bestand zitten (één keer laden): [lat, lon, naam, weg, plaatsen, beveiligd]
const PARKS = {FR: 'parkings-fr.json', PT: 'parkings-pt.json', DK: 'parkings-dk.json', PL: 'parkings-pl.json', CZ: 'parkings-cz.json', SE: 'parkings-se.json', NO: 'parkings-no.json', GB: 'parkings-gb.json', LT: 'parkings-lt.json', LV: 'parkings-lv.json', EE: 'parkings-ee.json', FI: 'parkings-fi.json', SK: 'parkings-sk.json', SI: 'parkings-si.json', HU: 'parkings-hu.json', RO: 'parkings-ro.json', HR: 'parkings-hr.json', BG: 'parkings-bg.json', GR: 'parkings-gr.json', RS: 'parkings-rs.json', IE: 'parkings-ie.json'};
let extraParks = [];
const CCS = ['all', ...Object.keys(SRC)];
let cc = 'all';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LANGS = Object.keys(I18N);
let lang = 'nl';
(() => {
  let saved = null;
  try { saved = localStorage.getItem('fw-lang'); } catch(e) {}
  const q = new URLSearchParams(location.search).get('lang');
  if (q && LANGS.includes(q)) { saved = q; try { localStorage.setItem('fw-lang', q); } catch(e) {} }
  if (saved && LANGS.includes(saved)) { lang = saved; return; }
  for (const l of (navigator.languages || [navigator.language || ''])) { const c = String(l).slice(0,2).toLowerCase(); if (LANGS.includes(c)) { lang = c; return; } }
  lang = 'en';
})();
let T = I18N[lang];
const w = s => (s && T.words[s]) || s;
// vaste zinnen vertalen, ook Duitse (via MELD_ALIAS in meldingen.js); onbekende tekst blijft zoals hij is
const tw = s => { if (!s) return s; const k = (window.MELD_ALIAS || {})[String(s).toLowerCase()]; return k ? (T.words[k] || k) : w(s); };
// Duitse plaatsaanduiding in de naam vertalen; plaatsnamen zelf blijven Duits
const placeName = x => x.cc !== 'DE' || !T.md ? x.name : String(x.name || '')
  .replace(/\(aus Richtung ([^)]+)\)/g, (m, p) => `(${T.md.from(p)})`)
  .replace(/ auf die (\S+) \(in Richtung ([^)]+)\)/g, (m, r, p) => ` → ${r} (${T.md.dir} ${p})`)
  .replace(/Betroffene Fahrtrichtung:\s*/g, T.md.dir + ' ')
  .replace(/^Verkehrsmeldung\b/, tw('Verkehrsmeldung'));
// extra regels bij een melding: soort werk, korte meldingen, max. breedte (alles vertaald)
const extras = x => [x.work ? tw(x.work) : '', ...(x.ev || []).map(tw), x.maxw && T.md ? T.md.width(x.maxw) : ''].filter(Boolean);
const tz = {timeZone:'Europe/Amsterdam'};
const fmtT = iso => new Date(iso).toLocaleTimeString(T.locale, {...tz, hour:'2-digit', minute:'2-digit'});
const fmtD = iso => new Date(iso).toLocaleDateString(T.locale, {...tz, weekday:'long', day:'numeric', month:'long'});
const fmtDT = iso => new Date(iso).toLocaleString(T.locale, {...tz, day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
const clean = s => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const roadTag = r => r ? `<span class="road${r[0]==='N'?' n':''}">${esc(r)}</span>` : '';

// Verenigd Koninkrijk: per landsdeel (Engeland, Schotland, Wales, Noord-Ierland) of er nu live gegevens zijn
const gbLive = () => (SRC.GB.d && SRC.GB.d.reg) || [false, false, false, false];
let groups = {};
const inCc = x => cc === 'all' || (x.cc || 'NL') === cc;
function merge(){
  const ds = Object.values(SRC).map(s => s.d).filter(Boolean);
  const live = ds.filter(d => !d.static);
  D = {gen: (live.length ? live : ds).map(d => d.gen).sort()[0] || '', files: ds.flatMap(d => d.files).sort((a,b) => b.delay - a.delay || (b.st||'').localeCompare(a.st||'')), inc: ds.flatMap(d => d.inc), parkings: ds.flatMap(d => d.parkings || [])};
}
function makeGroups(){
const F = D.files.filter(inCc), I = D.inc.filter(inCc);
groups = {
  files: F.map((f,i) => ({...f, k:'f'+i})),
  inc: I.filter(x => ['Ongeval','Gestrand voertuig','File / stilstaand verkeer','Obstakel op de weg'].includes(x.t)),
  dicht: I.filter(x => x.t === 'Afsluiting' && !x.lorry),
  lorry: I.filter(x => x.lorry)
};
['inc','dicht','lorry'].forEach(g => groups[g].forEach((x,i) => x.k = g+i));
const nFiles = groups.files.length;
// Portugal, Tsjechië, Slowakije, Slovenië, Roemenië, Kroatië en Bulgarije hebben geen live bron, Servië geen files, Denemarken, Zweden, Letland, Estland en Engeland soms niet, en Hongarije meldt files zelden of nooit: "0 files" zou lijken alsof er geen files zijn
document.getElementById('title').innerHTML = cc === 'PT' || cc === 'CZ' || cc === 'SK' || cc === 'SI' || cc === 'RO' || cc === 'HR' || cc === 'BG' || cc === 'IE' || ((cc === 'HU' || cc === 'RS') && !nFiles) || ((cc === 'GR' || cc === 'DK' || cc === 'SE' || cc === 'LV' || cc === 'EE' || cc === 'FI') && SRC[cc].d && SRC[cc].d.static) || (cc === 'GB' && !gbLive()[0]) ? esc(T.cc[cc]) : T.title(nFiles, groups.inc.length);
for (const g in groups) document.getElementById('c-'+g).textContent = groups[g].length;
age();
}
function age(){
  if (!D.gen) return;
  const plT = document.getElementById('pl-gen');
  if (plT) plT.textContent = plGen();
  const el = document.getElementById('when');
  // per land de stand tonen (alleen landen die nu gekozen zijn)
  const parts = [];
  let first = '';
  for (const c in SRC) {
    const d = SRC[c].d; if (!d || d.static || (cc !== 'all' && cc !== c)) continue;
    const min = Math.round((Date.now() - Date.parse(d.gen)) / 60000);
    if (!first || d.gen < first) first = d.gen;
    parts.push(`${esc(T.cc[c])}: <strong>${esc(fmtT(d.gen))}</strong> (${esc(min <= 1 ? T.now : T.ago(min))})${min > 30 ? ` <span class="tag">${esc(T.old)}</span>` : ''}`);
  }
  if (!parts.length) { el.innerHTML = `${esc(cc === 'AT' ? T.at.noLive : cc === 'CH' ? T.ch.noLive : cc === 'IT' ? T.it.noLive : cc === 'ES' ? T.es.noLive : cc === 'PT' ? T.pt.noLive : cc === 'PL' ? T.pl.noLive : cc === 'CZ' ? T.cz.noLive : cc === 'DK' ? T.dk.noLive : cc === 'SE' ? T.se.noLive : cc === 'NO' ? T.no.noLive : cc === 'GB' ? T.gb.noLive : cc === 'LT' ? T.lt.noLive : cc === 'LV' ? T.lv.noLive : cc === 'EE' ? T.ee.noLive : cc === 'FI' ? T.fi.noLive : cc === 'SK' ? T.sk.noLive : cc === 'SI' ? T.si.noLive : cc === 'HU' ? T.hu.noLive : cc === 'RO' ? T.ro.noLive : cc === 'HR' ? T.hr.noLive : cc === 'BG' ? T.bg.noLive : cc === 'GR' ? T.gr.noLive : cc === 'RS' ? T.rs.noLive : cc === 'IE' ? T.ie.noLive : T.noLiveWAL)}`; return; }
  el.innerHTML = `${esc(T.stand)} ${esc(fmtD(first || D.gen))} · ${parts.join(' · ')} · ${esc(T.counts(groups.lorry.filter(x => !x.info).length, groups.dicht.length))}`;
}

// map
const BOUNDS = {NL: [[50.75,3.36],[53.55,7.23]], DE: [[47.27,5.87],[55.06,15.04]], BE: [[50.68,2.54],[51.51,5.92]], WAL: [[49.49,2.84],[50.82,6.41]], FR: [[42.3,-4.8],[51.1,8.3]], AT: [[46.37,9.53],[49.02,17.16]], LU: [[49.44,5.73],[50.19,6.53]], CH: [[45.82,5.96],[47.81,10.49]], IT: [[36.6,6.6],[47.1,18.55]], ES: [[35.9,-9.4],[43.9,4.4]], PT: [[36.95,-9.55],[42.16,-6.18]], DK: [[54.5,8.0],[57.8,12.75]], PL: [[49.0,14.1],[54.9,24.2]], CZ: [[48.55,12.09],[51.06,18.86]], SE: [[55.3,10.9],[69.1,24.2]], NO: [[57.9,4.6],[71.2,31.1]], GB: [[49.9,-8.2],[59.3,1.8]], LT: [[53.88,20.95],[56.46,26.85]], LV: [[55.67,20.95],[58.09,28.25]], EE: [[57.5,21.75],[59.7,28.22]], FI: [[59.7,19.3],[70.1,31.6]], SK: [[47.73,16.83],[49.61,22.57]], SI: [[45.42,13.36],[46.88,16.6]], HU: [[45.73,16.11],[48.59,22.9]], RO: [[43.62,20.26],[48.27,29.72]], HR: [[42.38,13.49],[46.56,19.45]], BG: [[41.23,22.34],[44.23,28.61]], all: [[35.9,-9.55],[71.2,31.1]], GR: [[34.9,19.6],[41.75,28.25]], RS: [[42.23,18.84],[46.19,23.01]], IE: [[51.4,-10.6],[55.4,-5.95]]};
const map = L.map('map', {preferCanvas:true, zoomSnap:0.25, attributionControl:true}).fitBounds(BOUNDS.NL);
map.attributionControl.setPrefix('');
// bronnen in de hoek van de kaart; alleen die van het gekozen land (zie showSources)
const ATTR = {
  NL: 'NDW',
  DE: 'Die Autobahn GmbH des Bundes',
  BE: 'Verkeerscentrum Vlaanderen',
  WAL: 'SPW',
  FR: 'Bison Futé',
  AT: 'ASFINAG · Land Tirol',
  LU: 'CITA (Ponts et Chaussées)',
  CH: 'VDP ASTRA',
  IT: 'CCISS · Overture Maps Foundation',
  ES: 'DGT · Servei Català de Trànsit · Trafikoa (Open Data Euskadi)',
  PT: 'Overture Maps Foundation',
  DK: 'Vejdirektoratet · Overture Maps Foundation',
  PL: 'Krajowy Punkt Dostępowy GDDKiA · Overture Maps Foundation',
  CZ: 'Overture Maps Foundation',
  SK: 'Overture Maps Foundation',
  SI: 'Overture Maps Foundation',
  RO: 'Overture Maps Foundation',
  HR: 'Overture Maps Foundation',
  BG: 'Overture Maps Foundation',
  IE: 'Transport Infrastructure Ireland · Overture Maps Foundation',
  RS: '"Putevi Srbije" d.o.o., Overture Maps Foundation',
  GR: 'Attiki Odos (ODbL) · Hellastron (CC BY 4.0) · data.nap.gov.gr',
  HU: 'Magyar Közút (Útinform) · Overture Maps Foundation',
  SE: 'Trafikverket · Overture Maps Foundation',
  NO: 'Statens vegvesen',
  GB: 'Powered by National Highways\' Transport Data Feeds · Traffic Wales · TrafficwatchNI · Overture Maps Foundation',
  LT: 'AB Via Lietuva (eismoinfo.lt) · Overture Maps Foundation',
  LV: 'VSIA Latvijas Valsts ceļi (transportdata.gov.lv, CC0) · Overture Maps Foundation',
  // verwijzen met een link naar de dienst en naar Transpordiamet is verplicht volgens hun voorwaarden
  EE: '<a href="https://tarktee.ee/" target="_blank" rel="noopener">Tark Tee</a>, <a href="https://www.transpordiamet.ee/" target="_blank" rel="noopener">Transpordiamet</a> · Overture Maps Foundation',
  // bron, licentie en de link daarnaar zijn verplicht (CC BY 4.0)
  FI: 'Source: <a href="https://www.digitraffic.fi/en/" target="_blank" rel="noopener">Fintraffic / digitraffic.fi</a>, license <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC 4.0 BY</a> · Overture Maps Foundation'
};
let attrNow = '';
const css = getComputedStyle(document.documentElement);
const col = n => css.getPropertyValue(n).trim() || '#ccc';
const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, className: dark ? 'tiles dark' : 'tiles', attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);

// Landen waarvan we gegevens hebben: lichtblauw op de kaart. Land erbij? Zet de landcode hier (bestand staat in landen/).
const COUNTRIES = ['NL', 'DE', 'BE', 'FR', 'AT', 'LU', 'CH', 'IT', 'ES', 'PT', 'DK', 'PL', 'CZ', 'SE', 'NO', 'GB', 'LT', 'LV', 'EE', 'FI', 'SK', 'SI', 'HU', 'RO', 'HR', 'BG', 'GR', 'RS', 'IE'];
map.createPane('landen').style.zIndex = 250;
for (const c of COUNTRIES) fetch('landen/' + c + '.json').then(r => r.ok ? r.json() : null).then(rings => {
  if (rings) L.polygon(rings, {pane:'landen', interactive:false, color:'#1565c0', weight:1, opacity:.6, fillColor:'#1e88e5', fillOpacity: dark ? .18 : .14}).addTo(map);
}).catch(() => {});

const layer = L.layerGroup().addTo(map);
const byKey = {};
const RED = '#e4002b';

const km = m => (m/1000).toLocaleString(T.locale,{minimumFractionDigits:1,maximumFractionDigits:1});
// Duitse files hebben geen normale snelheid, wel soort (stilstand/langzaam) en of de file groeit of krimpt
// Belgische files hebben alleen een lengte; de vertraging is geschat (est) en krijgt ≈ in plaats van +
const fileExtra = f => f.ns ? T.speed(f.cs, f.ns, T.kmh) : [w(f.ty), f.cs ? T.avg(f.cs, T.kmh) : '', f.trend ? T.trend[f.trend] : ''].filter(Boolean).join(' · ');
// Denemarken geeft de extra reistijd als klasse (dt: "10–30") en niet altijd een lengte
const delayTxt = f => f.dt ? (f.len ? T.delay(f.dt, km(f.len)).replace('+', '≈ ') : `≈ ${f.dt} min`) : f.est ? T.delay(Math.round(f.delay/60), km(f.len)).replace('+', '≈') : T.delay(Math.round(f.delay/60), km(f.len));
function fileHtml(f){
  return `<b>${roadTag(f.road)}${esc(clean(placeName(f)))}</b>${f.nd ? (f.len ? '<br>' + km(f.len) + ' km' : '') : '<br>' + esc(delayTxt(f))}<br>${esc(fileExtra(f))}${f.cause ? ' · ' + esc(tw(f.cause)) : ''}${f.st && !f.ns ? '<br>' + esc(T.since) + ' ' + esc(fmtDT(f.st)) : ''}`;
}
function incHtml(x){
  const parts = [`<b>${roadTag(x.road)}${esc(w(x.sub || x.t))}</b>`];
  if (x.name) parts.push(esc(placeName(x)));
  if (x.lorry) parts.push(`<span class="tag">${esc(T.lorryOnly)}</span>`);
  if (x.cause) parts.push(esc(tw(x.cause)));
  for (const e of extras(x)) parts.push(esc(e));
  if (x.com) parts.push(esc(tw(x.com)));
  // vrije tekst uit Polen, Zweden en Duitsland: blijft in de eigen taal, met een knop om hem te laten vertalen
  if (x.det && (x.cc === 'PL' || x.cc === 'SE') && T.pl && T.se) parts.push(`<span class="m">${esc(x.cc === 'SE' ? T.se.det : T.pl.det)}</span> ${esc(x.det)}` +
    (lang === 'pl' && x.cc === 'PL' ? '' : ` <a href="https://translate.google.com/?sl=${x.cc === 'SE' ? 'sv' : 'pl'}&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`));
  // Noorwegen: de voorwaarden van Statens vegvesen staan vertalen van de tekst niet toe, dus zonder vertaalknop
  else if (x.det && x.cc === 'NO') parts.push(`<span class="m">${esc(T.no.det)}</span> ${esc(x.det)}`);
  else if (x.det && x.cc === 'GB') parts.push(`<span class="m">${esc(T.gb.det)}</span> ${esc(x.det)}` +
    (lang === 'en' ? '' : ` <a href="https://translate.google.com/?sl=en&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`));
  else if (x.det && x.cc === 'LT') parts.push(`<span class="m">${esc(T.lt.det)}</span> ${esc(x.det)}` +
    (lang === 'lt' ? '' : ` <a href="https://translate.google.com/?sl=lt&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`));
  else if (x.det && x.cc === 'LV') parts.push(`<span class="m">${esc(T.lv.det)}</span> ${esc(x.det)}` +
    (lang === 'lv' ? '' : ` <a href="https://translate.google.com/?sl=lv&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`));
  else if (x.det && x.cc === 'EE') parts.push(`<span class="m">${esc(T.ee.det)}</span> ${esc(x.det)}` +
    (lang === 'et' ? '' : ` <a href="https://translate.google.com/?sl=et&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`));
  else if (x.det && x.cc === 'HU') parts.push(`<span class="m">${esc(T.hu.det)}</span> ${esc(x.det)}` +
    (lang === 'hu' ? '' : ` <a href="https://translate.google.com/?sl=hu&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`));
  else if (x.det && x.cc === 'RS') parts.push(`<span class="m">${esc(T.rs.det)}</span> ${esc(x.det)}` +
    ` <a href="https://translate.google.com/?sl=sr&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`);
  else if (x.det && x.cc === 'GR') parts.push(`<span class="m">${esc(T.gr.det)}</span> ${esc(x.det)}` +
    ` <a href="https://translate.google.com/?sl=el&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det.split(' / ')[0])}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`);
  else if (x.det && x.cc === 'FI') parts.push(`<span class="m">${esc(T.fi.det)}</span> ${esc(x.det)}` +
    (` <a href="https://translate.google.com/?sl=fi&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr || 'Text übersetzen')} ↗</a>`));
  else if (x.det && T.md) parts.push(`<span class="m">${esc(T.md.det)}</span> ${esc(x.det)}` +
    (T.md.tr ? ` <a href="https://translate.google.com/?sl=de&amp;tl=${esc(lang)}&amp;text=${encodeURIComponent(x.det)}&amp;op=translate" target="_blank" rel="noopener">${esc(T.md.tr)} ↗</a>` : ''));
  if (x.proj && T.md) parts.push(`<span class="m">${esc(T.md.proj)} ${esc(x.proj)}</span>`);
  if (x.both) parts.push(esc(T.both));
  if (x.slip) parts.push(esc(T.slip));
  if (x.info === 'dose') parts.push(esc(fmtD(x.st) + ', ' + T.at.doseShort), esc(T.at.info.dose));
  else if (x.info === 'lueg') parts.push(esc(T.at.info.lueg), `<a href="https://www.asfinag.at/luegbruecke" target="_blank" rel="noopener">asfinag.at/luegbruecke ↗</a>`);
  else if (x.info) parts.push(esc(T.winterInfo));
  else parts.push(esc(T.since) + ' ' + esc(x.st ? fmtDT(x.st) : T.unknown) + (x.en ? ' ' + esc(T.until) + ' ' + esc(fmtDT(x.en)) : ''));
  return parts.join('<br>');
}
function addFile(f){
  const ls = [];
  for (const s of f.segs) {
    const heavy = s.h ?? (s.c < s.n * 0.4);
    // alleen een punt bekend (geen lengte): een lijn van 0 meter is onzichtbaar, dus een rondje
    if (s.p.every(q => q[0] === s.p[0][0] && q[1] === s.p[0][1])) ls.push(L.circleMarker(s.p[0], {radius:7, color: col('--bg'), weight:2, fillColor: heavy ? RED : '#f2849a', fillOpacity:1}));
    else ls.push(L.polyline(s.p, {color: heavy ? RED : '#f2849a', weight: heavy ? 6 : 5, opacity:.95}));
  }
  const g = L.featureGroup(ls).bindPopup(fileHtml(f)).addTo(layer);
  byKey[f.k] = g;
}
function addInc(x, grp){
  const items = [];
  if (x.line && x.line.length > 1) items.push(L.polyline(x.line, {color: grp==='lorry' ? RED : col('--ink'), weight:4, dashArray:'6 6'}));
  const style = {
    inc: {radius: x.t==='Ongeval' ? 8 : 6, color: col('--bg'), weight:2, fillColor: x.t==='Ongeval' ? RED : col('--ink'), fillOpacity:1},
    dicht: {radius:6, color: col('--ink'), weight:3, fillColor: col('--bg'), fillOpacity:1},
    lorry: {radius:8, color: RED, weight:4, fillColor: col('--bg'), fillOpacity:1}
  }[grp];
  items.push(L.circleMarker(x.p, style));
  const g = L.featureGroup(items).bindPopup(incHtml(x)).addTo(layer);
  byKey[x.k] = g;
}

// vrachtwagenparking: aantal plaatsen, en in Oostenrijk ook de live bezetting (pk.live)
function addParking(pk){
  const lv = pk.live, ta = T.at && T.at.park;
  const liveTxt = lv && ta ? `<br><strong${lv.full || lv.closed ? ` style="color:${RED}"` : ''}>${esc(lv.closed ? ta.closed : [lv.full ? ta.full : '', lv.free != null ? ta.free(lv.free, lv.tot || pk.pl) : ''].filter(Boolean).join(' · '))}</strong><br><span class="m">${esc(ta.at(fmtT(lv.t)))}</span>` : `<br><span class="m">${esc(T.park.noLive)}</span>`;
  const html = `<b>${roadTag(pk.road)}${esc(pk.name)}</b><br>${esc(pk.cc === 'PT' || pk.cc === 'DK' || pk.cc === 'CZ' || pk.cc === 'SE' || pk.cc === 'GB' || pk.cc === 'LT' || pk.cc === 'LV' || pk.cc === 'EE' || pk.cc === 'FI' || pk.cc === 'SK' || pk.cc === 'SI' || pk.cc === 'HU' || pk.cc === 'RO' || pk.cc === 'HR' || pk.cc === 'BG' || pk.cc === 'GR' || pk.cc === 'RS' || pk.cc === 'IE' ? T.pt.park : pk.cc === 'NO' ? T.no.park : T.park.title)}${pk.pl ? '<br>' + esc(T.park.pl(pk.pl)) : ''}${pk.vl ? ' · ' + esc(T.park.vl(pk.vl)) : ''}${pk.guarded ? '<br>' + esc(T.park.guarded) : ''}${liveTxt}`;
  // Frankrijk (~1.400), Oostenrijk (~240) en Zwitserland (~200 parkings): daarom lichte rondjes (canvas) in plaats van P-plaatjes; vol of dicht = rood
  if (pk.cc === 'FR' || pk.cc === 'AT' || pk.cc === 'LU' || pk.cc === 'CH' || pk.cc === 'IT' || pk.cc === 'PT' || pk.cc === 'DK' || pk.cc === 'PL' || pk.cc === 'CZ' || pk.cc === 'SE' || pk.cc === 'NO' || pk.cc === 'GB' || pk.cc === 'LT' || pk.cc === 'LV' || pk.cc === 'EE' || pk.cc === 'FI' || pk.cc === 'SK' || pk.cc === 'SI' || pk.cc === 'HU' || pk.cc === 'RO' || pk.cc === 'HR' || pk.cc === 'BG' || pk.cc === 'GR' || pk.cc === 'RS' || pk.cc === 'IE') L.circleMarker(pk.p, {radius: lv ? 6 : 5, color: col('--bg'), weight:1.5, fillColor: lv && (lv.full || lv.closed) ? RED : '#1565c0', fillOpacity:1}).bindPopup(html).addTo(layer);
  else L.marker(pk.p, {icon: L.divIcon({className:'pk', html:'P', iconSize:[20,20]}), title: pk.name, keyboard:false}).bindPopup(html).addTo(layer);
}
async function loadParks(){
  for (const c in PARKS) try {
    const r = await fetch(PARKS[c]); if (!r.ok) continue;
    const j = await r.json();
    extraParks = extraParks.concat((j.p || []).map(a => ({cc: c, p: [a[0], a[1]], name: a[2], road: a[3], pl: a[4], guarded: !!a[5]})));
  } catch(e) {}
  if (D.gen && tab === 'lorry') render();
}
// Rijverboden voor vrachtwagens boven de lijst, alleen voor landen die in beeld zijn:
// Frankrijk > 7,5 t (weekend/feestdagen en extra zaterdagen), Oostenrijk > 7,5 t (weekend/feestdagen, nacht, doseren Kufstein),
// Luxemburg > 7,5 t (doorgaand), Zwitserland > 3,5 t (nacht, zon- en feestdagen), Italië > 7,5 t, Spanje > 7,5 t (per weg)
// en Portugal (binnenring VCI van Porto, en gevaarlijke stoffen). Denemarken, Zweden, Noorwegen en het Verenigd Koninkrijk hebben geen rijverbod: daar alleen de andere regels, als het land gekozen is
// Wettelijke maximumsnelheden voor vrachtwagens van het gekozen land (snelheid.json, vaste gegevens; gemaakt met scripts/snelheid/maak-snelheid.js)
let SPEED = null, speedOpen = true;
function loadSpeed(){ if (!SPEED) fetch('snelheid.json').then(r => r.ok ? r.json() : null).then(j => { SPEED = j; if (j) showBan(); }).catch(() => {}); }
loadSpeed(); setInterval(loadSpeed, 60e3); // lukte het niet, dan elke minuut opnieuw
function speedTable(){
  const land = cc === 'WAL' ? 'BE' : cc, C = SPEED && SPEED.countries[land];
  if (!C) return '';
  const L = SPEED.labels[lang] || SPEED.labels.en, num = n => n.toLocaleString(T.locale), today = new Date().toLocaleDateString('sv-SE', tz);
  const rows = C.rules.filter(r => (!r.valid_from || today >= r.valid_from) && (!r.valid_until || today <= r.valid_until) && (land !== 'BE' || (r.region === 'wallonia') === (cc === 'WAL')));
  const veh = v => !v ? '' : ' ' + L.veh[v.length === 1 ? v[0] : v.includes('solo') ? 'solo_semi' : 'combi'];
  const cols = Object.keys(rows[0].limits).map((k, i) => [k, L.col[i]]).filter(([k]) => rows.some(r => r.limits[k] !== null));
  let reg = null, body = '';
  for (const r of rows) {
    if (r.region && r.region !== reg) body += `<tr><th colspan="${cols.length + 1}" scope="rowgroup" class="reg">${esc(L.reg[reg = r.region])}</th></tr>`;
    body += `<tr><th scope="row"><span class="t">${esc(r.up_to_t ? num(r.over_t) + '–' + num(r.up_to_t) : '> ' + num(r.over_t))} t</span>${esc(veh(r.vehicles))}</th>${cols.map(([k]) => `<td>${r.limits[k] === null ? '–' : r.limits[k]}</td>`).join('')}</tr>`;
  }
  const note = C.note && (C.note[lang] || C.note.en);
  return `<details class="exc" data-c="SPD"${speedOpen ? ' open' : ''}><summary>${esc(L.title)} (${esc(C.unit === 'mph' ? 'mph' : T.kmh)})</summary><table class="spd"><thead><tr><td></td>${cols.map(([, t]) => `<th scope="col">${esc(t)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>` +
    `${note ? esc(note) + ' ' : ''}${esc(L.foot)} ${C.sources.map((u, i, all) => { const h = x => new URL(x).hostname.replace(/^www\./, ''), n = all.filter(x => h(x) === h(u)); return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(h(u) + (n.length > 1 ? ' ' + (n.indexOf(u) + 1) : ''))} ↗</a>`; }).join(' · ')}</details>`;
}
let excOpen = false, excOpenCH = false, excOpenIT = false, excOpenES = false, listOpenES = false, listOpenPT = false, listOpenDK = false, excOpenPL = false, listOpenPL = false, excOpenCZ = false, listOpenCZ = false, listOpenSE = false, listOpenNO = false, listOpenGB = false, listOpenLT = false, listOpenLV = false, listOpenEE = false, listOpenFI = false, excOpenSK = false, listOpenSK = false, excOpenSI = false, listOpenSI = false, excOpenHU = false, listOpenHU = false, excOpenRO = false, listOpenRO = false, roadsOpenRO = false, excOpenHR = false, listOpenHR = false, roadsOpenHR = false, excOpenBG = false, listOpenBG = false, roadsOpenBG = false, excOpenGR = false, listOpenGR = false, roadsOpenGR = false, listOpenRS = false, listOpenIE = false;
function showBan(){
  const el = document.getElementById('ban');
  const day = iso => new Date(iso).toLocaleString(T.locale, {...tz, weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
  const lines = [];
  let on = false;
  const fr = SRC.FR.d && SRC.FR.d.ban;
  if (fr && T.ban && (cc === 'all' || cc === 'FR')) {
    const kind = p => p.k === 'ara' ? ' (' + T.ban.ara + ')' : p.k === 'summer' ? ' (' + T.ban.summer + ')' : '';
    const parts = (fr.now || []).map(p => `<strong>${esc(T.ban.now(day(p.en)))}</strong>${esc(kind(p))}`);
    if (fr.next) parts.push(esc(T.ban.next(day(fr.next.st), day(fr.next.en)) + kind(fr.next)));
    lines.push(`<b>${esc(T.ban.title)}</b> ${parts.join(' · ')}`, `<span class="toll">${esc(T.ban.toll)}</span>`);
    on = on || !!(fr.now && fr.now.length);
  }
  const atD = SRC.AT.d, at = atD && atD.ban;
  if (at && T.at && (cc === 'all' || cc === 'AT')) {
    const B = T.at.ban, kind = p => p.k === 'hol' ? ' (' + B.hol + ')' : '';
    const parts = (at.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
    if (at.next) parts.push(esc(B.next(day(at.next.st), day(at.next.en)) + kind(at.next)));
    lines.push(`<b>${esc(B.title)}</b> ${parts.join(' · ')}`);
    if (atD.dose) lines.push(atD.dose.today ? `<strong>${esc(B.dose('', true))}</strong>` : esc(B.dose(day(atD.dose.st), false)));
    if (cc === 'AT') lines.push(esc(B.night), esc(B.tirol));
    on = on || !!(at.now && at.now.length) || !!(atD.dose && atD.dose.today);
  }
  // Luxemburg: zon- en feestdagverbod > 7,5 t voor doorgaand verkeer, apart naar Frankrijk en naar Duitsland
  const lu = SRC.LU.d && SRC.LU.d.ban;
  let luExc = '';
  if (lu && T.lu && (cc === 'all' || cc === 'LU')) {
    const B = T.lu.ban, kind = p => p.k === 'hol' ? ' (' + B.hol + ')' : '';
    for (const dir of ['fr', 'de']) {
      const x = lu[dir]; if (!x) continue;
      const parts = (x.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
      if (x.next) parts.push(esc(B.next(day(x.next.st), day(x.next.en)) + kind(x.next)));
      lines.push(`<b>${esc(B.title[dir])}</b> ${parts.join(' · ')}`);
      on = on || !!(x.now && x.now.length);
    }
    if (cc === 'LU') lines.push(esc(B.extra));
    // inklapbaar: uitzonderingen op het verbod (art. 2); blijft open of dicht bij het verversen
    const X = T.lu.exc;
    if (X) luExc = `<details class="exc"${excOpen ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      `<a href="https://legilux.public.lu/eli/etat/leg/rgd/1997/07/19/n2/consolide/20241223" target="_blank" rel="noopener">${esc(X.src)} ↗</a></details>`;
  }
  // Zwitserland: elke nacht en op zon- en feestdagen, > 3,5 t (de woorden NU/volgende/feestdag zijn die van Luxemburg)
  const chB = SRC.CH.d && SRC.CH.d.ban;
  let chExc = '';
  if (chB && T.ch && T.lu && (cc === 'all' || cc === 'CH')) {
    const B = T.lu.ban, X = T.ch, kind = p => p.k === 'hol' ? ' (' + B.hol + ')' : '';
    const parts = (chB.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
    if (chB.next) parts.push(esc(B.next(day(chB.next.st), day(chB.next.en)) + kind(chB.next)));
    if (chB.day) parts.push(esc(day(chB.day.st) + ' – ' + day(chB.day.en) + kind(chB.day)));
    lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!(chB.now && chB.now.length);
    if (cc === 'CH') lines.push(esc(X.night), esc(X.canton));
    chExc = `<details class="exc" data-c="CH"${excOpenCH ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}${cc === 'all' ? ' (' + esc(T.cc.CH.replace(/ \(.*/, '')) + ')' : ''}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      `<a href="https://www.fedlex.admin.ch/eli/cc/1962/1364_1409_1420/de#art_91_a" target="_blank" rel="noopener">${esc(X.src)} ↗</a></details>`;
  }
  // Italië: zon- en feestdagen en extra dagen uit het jaarlijkse besluit, > 7,5 t buiten de bebouwde kom
  const itB = SRC.IT.d && SRC.IT.d.ban;
  let itExc = '';
  if (itB && T.it && T.lu && (cc === 'all' || cc === 'IT')) {
    const B = T.lu.ban, X = T.it;
    const parts = (itB.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>`);
    if (itB.next) parts.push(esc(B.next(day(itB.next.st), day(itB.next.en))));
    if (parts.length) lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!(itB.now && itB.now.length);
    if (cc === 'IT') {
      lines.push(esc(X.scope), esc(X.abroad));
      itExc = `<details class="exc" data-c="IT"${excOpenIT ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
        `<a href="https://www.faiferrara.it/wp-content/uploads/2026/12/DM_282.11-12-2026-divieti-circolazione-2027.pdf" target="_blank" rel="noopener">${esc(X.src)} ↗</a></details>`;
    }
  }
  // Spanje: geen landelijk verbod, maar per weg, rijrichting en tijd (> 7,5 t); plus wegen die altijd verboden zijn en gevaarlijke stoffen
  const esB = SRC.ES.d && SRC.ES.d.ban;
  let esExc = '';
  if (esB && T.es && T.lu && (cc === 'all' || cc === 'ES')) {
    const B = T.lu.ban, X = T.es, t = Date.now(), num = n => n.toLocaleString(T.locale, {maximumFractionDigits:1});
    const group = (l, key) => Object.values(l.reduce((o, p) => { (o[key(p)] = o[key(p)] || []).push(p); return o; }, {}));
    const list = (esB.list || []).filter(p => Date.parse(p.en) > t), nowL = list.filter(p => Date.parse(p.st) <= t);
    const later = list.filter(p => Date.parse(p.st) > t), nextL = later.filter(p => p.st === later[0].st);
    const dir = p => p.to ? ' → ' + p.to : p.out ? ' ' + p.out + ' →' : '';
    // korte vorm: "N-230 → Frontera Francia, A-8 → Bilbao (+2)"
    const short = l => { const u = [...new Set(l.map(p => p.road + dir(p)))]; return u.slice(0, 3).join(', ') + (u.length > 3 ? ` (+${u.length - 3})` : ''); };
    const parts = group(nowL, p => p.en).map(l => `<strong>${esc(B.now(day(l[0].en)) + ': ' + short(l))}</strong>`);
    parts.push(...group(nextL, p => p.en).slice(0, 2).map(l => esc(B.next(day(l[0].st), day(l[0].en)) + ': ' + short(l))));
    if (parts.length) lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!nowL.length;
    if (cc === 'ES') {
      lines.push(esc(X.scope));
      const a0 = (esB.adr || []).find(p => Date.parse(p.en) > t);
      if (a0) {
        const reg = a0.reg ? ` (${a0.reg})` : '';
        lines.push(`<b>${esc(X.adr)}</b> ` + (Date.parse(a0.st) <= t ? `<strong>${esc(B.now(day(a0.en)) + reg)}</strong>` : esc(B.next(day(a0.st), day(a0.en)) + reg)));
      }
      const veh = {'7.5': '> ' + num(7.5) + ' t', '4x': X.axles, '26': '> 26 t'};
      const kms = p => p.km ? 'km ' + (Array.isArray(p.km[0]) ? p.km : [p.km]).map(k => num(k[0]) + '–' + num(k[1])).join(', ') + ' ' : '';
      const row = (p, extra) => `<li>${roadTag(p.road)}${esc(kms(p) + '(' + [p.a, p.b].filter(Boolean).join(' – ') + ')' + dir(p) + (extra ? ' · ' + extra : ''))}</li>`;
      esExc = `<details class="exc" data-c="ESL"${listOpenES ? ' open' : ''}><summary>${esc(X.list)}</summary>` +
        group(list, p => p.st + p.en).map(l => `<b>${esc(day(l[0].st) + ' – ' + day(l[0].en))}</b><ul>${l.map(p => row(p, p.home ? X.home : '')).join('')}</ul>`).join('') +
        `<b>${esc(X.perm)}</b><ul>${(esB.perm || []).map(p => row(p, [veh[p.veh], p.h, p.tr ? X.transit : ''].filter(Boolean).join(' · '))).join('')}</ul></details>` +
        `<details class="exc" data-c="ES"${excOpenES ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
        `<a href="https://www.dgt.es/conoce-el-estado-del-trafico/restricciones-a-la-circulacion/" target="_blank" rel="noopener">${esc(X.src)} ↗</a></details>`;
    }
  }
  // Portugal: geen landelijk verbod; wel de VCI (binnenring Porto) op werkdagen, en gevaarlijke stoffen. Tijden in Portugese tijd (1 uur vroeger)
  const ptB = SRC.PT.d && SRC.PT.d.ban;
  let ptExc = '';
  if (ptB && T.pt && T.lu && (cc === 'all' || cc === 'PT')) {
    const B = T.lu.ban, X = T.pt;
    const dayPT = iso => new Date(iso).toLocaleString(T.locale, {timeZone:'Europe/Lisbon', weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
    const when = b => [...b.now.map(p => `<strong>${esc(B.now(dayPT(p.en)))}</strong>`), b.next ? esc(B.next(dayPT(b.next.st), dayPT(b.next.en))) : ''].filter(Boolean).join(' · ');
    lines.push(`<b>${esc(X.vci)}</b> ${when(ptB.vci)}`);
    on = on || !!ptB.vci.now.length;
    if (cc === 'PT') {
      lines.push(esc(X.scope), `<b>${esc(X.tank)}</b> ${when(ptB.tank)}`, esc(X.gen));
      const roads = l => `<ul>${l.map(([r, s]) => `<li>${roadTag(r)}${esc(s)}</li>`).join('')}</ul>`;
      ptExc = `<details class="exc" data-c="PT"${listOpenPT ? ' open' : ''}><summary>${esc(X.list)}</summary>` +
        `<b>${esc(X.eve)}</b> ${when(ptB.eve)}${roads(ptB.roads.eve)}<b>${esc(X.mon)}</b> ${when(ptB.mon)}${roads(ptB.roads.lis.concat(ptB.roads.opo))}` +
        `<b>Ponte 25 de Abril</b><ul><li>${esc(X.bridge)}</li></ul><b>${esc(T.lu.exc.sum)}</b><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
        `<a href="https://diariodarepublica.pt/dr/detalhe/portaria/281-2019-124324705" target="_blank" rel="noopener">Portaria 281/2019 ↗</a> · ` +
        `<a href="https://www.imt-ip.pt/noticias/novas-regras-para-veiculos-pesados-na-vci-entram-em-vigor-a-15-de-setembro/" target="_blank" rel="noopener">VCI (IMT) ↗</a></details>`;
    }
  }
  // Denemarken: geen rijverbod; wel kilometerheffing, inhaalverbod, milieuzones en regels op de grote bruggen (vaste tekst)
  let dkExc = '';
  if (T.dk && cc === 'DK') {
    const X = T.dk, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(X.tollT)}</b> ${esc(X.toll)}`);
    dkExc = `<details class="exc" data-c="DK"${listOpenDK ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://vejafgifter.dk/en/rates/', 'vejafgifter.dk'), a('https://www.retsinformation.dk/eli/lta/2026/588/pdf', 'Miljøzoner (BEK 588/2026)'), a('https://storebaelt.dk/en/traffic-weather/vehicles-and-vulnerability-to-wind/', 'Storebælt'), a('https://www.oresundsbron.com/en/business/hazardous-goods', 'Øresundsbron')].join(' · ') + '</details>';
  }
  // Polen: feestdagen, de avond ervoor en de weekenden in de zomervakantie, > 12 t op alle wegen
  const plB = SRC.PL.d && SRC.PL.d.ban;
  let plExc = '';
  if (plB && T.pl && T.lu && (cc === 'all' || cc === 'PL')) {
    const B = T.lu.ban, X = T.pl, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`, kind = p => p.k === 'hol' ? ' (' + B.hol + ')' : '';
    const parts = (plB.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
    if (plB.next) parts.push(esc(B.next(day(plB.next.st), day(plB.next.en)) + kind(plB.next)));
    lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!(plB.now && plB.now.length);
    if (cc === 'PL') {
      lines.push(esc(X.scope), `<b>${esc(X.tollT)}</b> ${esc(X.toll)}`);
      plExc = `<details class="exc" data-c="PL"${excOpenPL ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
        a('https://api.sejm.gov.pl/eli/acts/DU/2023/2423/text.pdf', 'Dz.U. 2023 poz. 2423') + ' · ' + a('https://eli.gov.pl/eli/DU/2026/1110/ogl', 'Dz.U. 2026 poz. 1110') + '</details>' +
        `<details class="exc" data-c="PLL"${listOpenPL ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + a('https://etoll.gov.pl/', 'etoll.gov.pl') + '</details>';
    }
  }
  // Tsjechië: zon- en feestdagen, en vrijdag en zaterdag in juli en augustus, op snelwegen en hoofdwegen
  const czB = SRC.CZ.d && SRC.CZ.d.ban;
  let czExc = '';
  if (czB && T.cz && T.pl && T.lu && (cc === 'all' || cc === 'CZ')) {
    const B = T.lu.ban, X = T.cz, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`, kind = p => p.k === 'hol' ? ' (' + B.hol + ')' : '';
    const parts = (czB.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
    if (czB.next) parts.push(esc(B.next(day(czB.next.st), day(czB.next.en)) + kind(czB.next)));
    lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!(czB.now && czB.now.length);
    if (cc === 'CZ') {
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      czExc = `<details class="exc" data-c="CZ"${excOpenCZ ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + a('https://www.zakonyprolidi.cz/cs/2000-361#p43', 'Zákon č. 361/2000 Sb., § 43') + '</details>' +
        `<details class="exc" data-c="CZL"${listOpenCZ ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + a('https://myto.gov.cz/en', 'myto.gov.cz') + '</details>';
    }
  }
  // Zweden: geen rijverbod; wel wegenvignet, winterbanden, nachtregels in steden, milieuzones en bruggeld (vaste tekst)
  let seExc = '';
  if (T.se && T.pl && cc === 'SE') {
    const X = T.se, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    seExc = `<details class="exc" data-c="SE"${listOpenSE ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://www.skatteverket.se/foretag/skatterochavdrag/bilochtrafikiforetaget/vagavgiftforutlandskatungafordon.4.18e1b10334ebe8bc80004721.html', 'Skatteverket (vägavgift)'), a('https://www.transportstyrelsen.se/sv/vinterdack', 'Vinterdäck'), a('https://transportstyrelsen.se/sv/vagtrafik/Miljo/miljozoner/', 'Miljözoner'), a('https://www.transportstyrelsen.se/en/road/vehicles/taxes-and-fees/road-tolls/infrastructure-charges', 'Infrastructure charges')].join(' · ') + '</details>';
  }
  // Noorwegen: geen rijverbod; wel verplichte tolbadge, winterbanden, sneeuwkettingen en bergpassen (vaste tekst)
  let noExc = '';
  if (T.no && T.pl && cc === 'NO') {
    const X = T.no, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    noExc = `<details class="exc" data-c="NO"${listOpenNO ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://www.autopass.no/en/user/compulsory-tag/', 'AutoPASS'), a('https://www.vegvesen.no/en/vehicles/professional-transport/tyres-and-chains/', 'Tyres and chains'), a('https://www.vegvesen.no/en/vehicles/professional-transport/', 'Professional transport'), a('https://www.vegvesen.no/trafikk/', 'vegvesen.no/trafikk')].join(' · ') + '</details>';
  }
  // Verenigd Koninkrijk: geen landelijk rijverbod; wel HGV levy, steden, bruggen en maximumsnelheden (vaste tekst), en van welke landsdelen er nu niets binnenkomt
  let gbExc = '';
  if (T.gb && T.pl && cc === 'GB') {
    const X = T.gb, off = X.reg.filter((x, i) => !gbLive()[i]), a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    if (off.length && off.length < 4) lines.push(`<b>${esc(X.off)}</b> ${esc(off.join(', '))}`);
    gbExc = `<details class="exc" data-c="GB"${listOpenGB ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://www.gov.uk/hgv-levy', 'HGV levy'), a('https://www.londoncouncils.gov.uk/services/london-lorry-control', 'London Lorry Control'), a('https://tfl.gov.uk/modes/driving/direct-vision-standard-and-hgv-safety-permit', 'HGV safety permit'), a('https://tfl.gov.uk/modes/driving/low-emission-zone/your-vehicle-and-lez', 'LEZ'), a('https://www.gov.uk/pay-dartford-crossing-charge', 'Dart Charge'), a('https://www.gov.uk/speed-limits', 'Speed limits'), a('https://www.mygov.scot/low-emission-zones', 'LEZ Scotland'), a('https://nationalhighways.co.uk/roads-and-travel/live-travel-updates/the-severn-bridges/m48-severn-bridge-weight-restriction/', 'M48 Severn Bridge'), a('https://www.gov.wales/a5-menai-bridge-frequently-asked-questions', 'A5 Menai Bridge'), a('https://www.legislation.gov.uk/ssi/2026/366/made', 'SSI 2026/366'), a('https://www.nidirect.gov.uk/articles/speed-limits-and-penalties-breaking-them', 'Speed limits NI')].join(' · ') + '</details>';
  }
  // Litouwen: geen rijverbod gevonden (niet officieel bevestigd, dat staat er zo bij); tol per kilometer, snelheid en sneeuwkettingen (vaste tekst)
  let ltExc = '';
  if (T.lt && T.pl && cc === 'LT') {
    const X = T.lt, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    ltExc = `<details class="exc" data-c="LT"${listOpenLT ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://vialietuva.lt/en/via-toll-en', 'Via Toll'), a('https://eismoinfo.lt/', 'eismoinfo.lt')].join(' · ') + '</details>';
  }
  // Letland: geen rijverbod gevonden (niet officieel bevestigd, dat staat er zo bij); vignet, regels in Riga, snelheid en grens (vaste tekst)
  let lvExc = '';
  if (T.lv && T.pl && cc === 'LV') {
    const X = T.lv, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    lvExc = `<details class="exc" data-c="LV"${listOpenLV ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://www.lvvignette.eu/', 'lvvignette.eu'), a('https://lvrobeza.lv/en/', 'lvrobeza.lv')].join(' · ') + '</details>';
  }
  // Estland: geen rijverbod gevonden (niet officieel bevestigd, dat staat er zo bij); tol, grens, steden, snelheid en winterbanden (vaste tekst)
  let eeExc = '';
  if (T.ee && T.pl && cc === 'EE') {
    const X = T.ee, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    eeExc = `<details class="exc" data-c="EE"${listOpenEE ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://teetasu.ee/', 'teetasu.ee'), a('https://tarktee.ee/', 'tarktee.ee'), a('https://www.tallinn.ee/en/heavy-transport', 'tallinn.ee')].join(' · ') + '</details>';
  }
  // Finland: geen rijverbod en geen tol gevonden (niet officieel bevestigd, dat staat er zo bij); winterbanden, Helsinki, maten en grens (vaste tekst)
  let fiExc = '';
  if (T.fi && T.pl && cc === 'FI') {
    const X = T.fi, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    fiExc = `<details class="exc" data-c="FI"${listOpenFI ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://liikennetilanne.fintraffic.fi/', 'fintraffic.fi'), a('https://hel.fi/en/business-and-work/apply-for-permits-and-facilities/special-heavy-traffic-permit-for-helsinki-city-centre', 'hel.fi')].join(' · ') + '</details>';
  }
  // Servië: geen algemeen rijverbod gevonden (niet officieel bevestigd, dat staat er zo bij); tol met TAG, winter, bruggen en Belgrado (vaste tekst)
  let rsExc = '';
  if (T.rs && T.pl && cc === 'RS') {
    const X = T.rs, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    rsExc = `<details class="exc" data-c="RS"${listOpenRS ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://www.amss.org.rs/na-putu/stanje-na-putu/strana/mapa', 'amss.org.rs'), a('https://www.putevi-srbije.rs/stanje/mapa_radova_1.html', 'putevi-srbije.rs'), a('https://toll4all.com/', 'toll4all.com')].join(' · ') + '</details>';
  }
  // Ierland: geen algemeen rijverbod gevonden (niet officieel bevestigd, dat staat er zo bij); tol, Dublin, tunnel en rijstroken (vaste tekst)
  let ieExc = '';
  if (T.ie && T.pl && cc === 'IE') {
    const X = T.ie, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    lines.push(`<b>${esc(X.gen)}</b>`, `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
    ieExc = `<details class="exc" data-c="IE"${listOpenIE ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` +
      [a('https://traffic.tii.ie/', 'traffic.tii.ie'), a('https://www.dublincity.ie/residential/transportation/hgv-management/how-apply-heavy-goods-vehicle-permits', 'dublincity.ie'), a('https://dublintunnel.ie/information-for-hauliers/', 'dublintunnel.ie'), a('https://www.eflow.ie/', 'eflow.ie')].join(' · ') + '</details>';
  }
  // Slowakije: zon- en feestdagen, en zaterdag in juli en augustus, op snelwegen en hoofdwegen
  const skB = SRC.SK.d && SRC.SK.d.ban;
  let skExc = '';
  if (skB && T.sk && T.pl && T.lu && (cc === 'all' || cc === 'SK')) {
    const B = T.lu.ban, X = T.sk, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`, kind = p => p.k === 'hol' ? ' (' + B.hol + ')' : '';
    const parts = (skB.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
    if (skB.next) parts.push(esc(B.next(day(skB.next.st), day(skB.next.en)) + kind(skB.next)));
    lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!(skB.now && skB.now.length);
    if (cc === 'SK') {
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      skExc = `<details class="exc" data-c="SK"${excOpenSK ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + a('https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2009/8/', 'Zákon č. 8/2009 Z. z., § 39') + '</details>' +
        `<details class="exc" data-c="SKL"${listOpenSK ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + [a('https://www.emyto.sk/en/changes-1-january-2027', 'emyto.sk'), a('https://www.mindop.sk/media/tlacove-spravy/detail/tranzitna-doprava-je-presmerovana-z-pristavneho-mosta-na-obchvat', 'Prístavný most (mindop.sk)')].join(' · ') + '</details>';
    }
  }
  // Slovenië: zon- en feestdagen, Goede Vrijdag, en zaterdag in de zomer (op de wegen naar de kust langer: twee periodes op één dag)
  const siB = SRC.SI.d && SRC.SI.d.ban;
  let siExc = '';
  if (siB && T.si && T.pl && T.lu && (cc === 'all' || cc === 'SI')) {
    const B = T.lu.ban, X = T.si, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    const kind = p => p.k === 'hol' ? ' (' + B.hol + ')' : X[p.k] ? ' (' + X[p.k] + ')' : '';
    const parts = (siB.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
    for (const p of siB.next || []) parts.push(esc(B.next(day(p.st), day(p.en)) + kind(p)));
    lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!(siB.now && siB.now.length);
    if (cc === 'SI') {
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      siExc = `<details class="exc" data-c="SI"${excOpenSI ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + a('https://promet.si/en/general-limitations', 'promet.si') + '</details>' +
        `<details class="exc" data-c="SIL"${listOpenSI ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + [a('https://www.darsgo.si/', 'darsgo.si'), a('https://pisrs.si/pregledPredpisa?id=ZAKO5793', 'ZPrCP'), a('https://promet.si/en/preparations-for-winter-conditions-', 'promet.si')].join(' · ') + '</details>';
    }
  }
  // Hongarije: zon- en feestdagen, en zaterdag in juli en augustus; in de winter niet voor internationaal vervoer met Euro 6 (p.w)
  const huB = SRC.HU.d && SRC.HU.d.ban;
  let huExc = '';
  if (huB && T.hu && T.pl && T.lu && (cc === 'all' || cc === 'HU')) {
    const B = T.lu.ban, X = T.hu, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    const kind = p => { const k = [p.k === 'hol' ? B.hol : p.k === 'sat' ? X.sat : '', p.w ? X.win : ''].filter(Boolean).join('; '); return k ? ' (' + k + ')' : ''; };
    const parts = (huB.now || []).map(p => `<strong>${esc(B.now(day(p.en)))}</strong>${esc(kind(p))}`);
    for (const p of huB.next || []) parts.push(esc(B.next(day(p.st), day(p.en)) + kind(p)));
    lines.push(`<b>${esc(X.title)}</b> ${parts.join(' · ')}`);
    on = on || !!(huB.now && huB.now.length);
    if (cc === 'HU') {
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      huExc = `<details class="exc" data-c="HU"${excOpenHU ? ' open' : ''}><summary>${esc(T.lu.exc.sum)}</summary><ul>${X.exc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + a('https://njt.jog.gov.hu/jogszabaly/2008-190-20-22', '190/2008. Korm. rendelet') + '</details>' +
        `<details class="exc" data-c="HUL"${listOpenHU ? ' open' : ''}><summary>${esc(X.sum)}</summary><ul>${X.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` + [a('https://hu-go.hu/', 'hu-go.hu'), a('https://njt.jog.gov.hu/jogszabaly/1975-1-20-24', 'KRESZ'), a('https://www.budapestkozut.hu/teherforgalom/korlatozott-ovezetek/mik-a-korlatozott-ovezetek/', 'budapestkozut.hu'), a('https://bireg.gov.hu/info/en/index.html', 'bireg.gov.hu')].join(' · ') + '</details>';
    }
  }
  // Roemenië: alleen op bepaalde wegen, in Roemeense tijd. De DN1 geldt bijna altijd en staat daarom alleen bij het land zelf
  const roB = SRC.RO.d && SRC.RO.d.ban;
  let roExc = '';
  if (roB && T.ro && T.pl && T.lu && (cc === 'all' || cc === 'RO')) {
    const B = T.lu.ban, X = T.ro, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    const RO_ROADS = {A2C: 'A2 → Constanța', A2B: 'A2 → București', DN7: 'DN7 Pitești–Veștem', DN39: 'DN39 Agigea–Mangalia', DN22C: 'DN22C → Cernavodă', DN1P: 'DN1 Otopeni–Ploiești', DN1B: 'DN1 Ploiești–Brașov'};
    const dayRO = iso => new Date(iso).toLocaleString(T.locale, {timeZone:'Europe/Bucharest', weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
    const kind = k => { const x = k === 'hol' ? B.hol : X[k]; return x ? ` (${esc(x)})` : ''; };
    // wegen met dezelfde tijd en reden samen
    const group = (l, f) => { const m = new Map(); for (const p of l) { const k = [p.k, p.st, p.en].join(); if (!m.has(k)) m.set(k, {p, r: []}); m.get(k).r.push(RO_ROADS[p.r] || p.r); } return [...m.values()].map(({p, r}) => `${esc(r.join(', '))}: ${f(p)}${kind(p.k)}`); };
    const show = q => [...group(q.now || [], p => `<strong>${esc(B.now(dayRO(p.en)))}</strong>`), ...group(q.next || [], p => esc(B.next(dayRO(p.st), dayRO(p.en))))].join(' · ');
    lines.push(`<b>${esc(X.title)}</b> ${show(roB)}`);
    on = on || !!(roB.now && roB.now.length);
    if (cc === 'RO') {
      if (roB.dn1) { lines.push(`<b>${esc(X.dn1T)}</b> ${show(roB.dn1)}`); on = on || !!(roB.dn1.now && roB.dn1.now.length); }
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      const det = (c, open, sum, l, links) => `<details class="exc" data-c="${c}"${open ? ' open' : ''}><summary>${esc(sum)}</summary><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${links.join(' · ')}</details>`;
      const ord = a('https://legislatie.just.ro/Public/DetaliiDocument/208692', 'Ordin 1249/132/2018');
      roExc = det('ROR', roadsOpenRO, X.roadsT, X.roads, [ord, a('https://www.economica.net/transportatori-autorizatii-dn1_1000523.html', 'economica.net (DN1)')]) +
        det('RO', excOpenRO, T.lu.exc.sum, X.exc, [ord]) +
        det('ROL', listOpenRO, X.sum, X.list, [a('https://dispecerat.andnet.ro/', 'CNAIR dispecerat'), a('https://etoll.ro/', 'etoll.ro'), a('https://www3.pmb.ro/transport', 'pmb.ro'), a('https://vidincalafatbridge.bg/en/charges', 'vidincalafatbridge.bg')]);
    }
  }
  // Kroatië: kust en Istrië, en de D2 apart (elke zondag); zelfde tijdzone als Nederland
  const hrB = SRC.HR.d && SRC.HR.d.ban;
  let hrExc = '';
  if (hrB && T.hr && T.pl && T.lu && (cc === 'all' || cc === 'HR')) {
    const B = T.lu.ban, X = T.hr, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    const row = (p, txt) => `${esc(p.r === 'KUST' ? X.coast : 'D2 Varaždin–Dubrava Križovljanska')}: ${txt} (${esc(p.k === 'hol' ? B.hol : X[p.k])})`;
    lines.push(`<b>${esc(X.title)}</b> ` + [...hrB.now.map(p => row(p, `<strong>${esc(B.now(day(p.en)))}</strong>`)), ...hrB.next.map(p => row(p, esc(B.next(day(p.st), day(p.en)))))].join(' · '));
    on = on || !!hrB.now.length;
    if (cc === 'HR') {
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      const det = (c, open, sum, l, links) => `<details class="exc" data-c="${c}"${open ? ' open' : ''}><summary>${esc(sum)}</summary><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${links.join(' · ')}</details>`;
      const hak = a('https://www.hak.hr/info/korisne-informacije/zabrane-za-teretna-vozila/', 'hak.hr');
      hrExc = det('HRR', roadsOpenHR, X.roadsT, X.roads, [hak]) + det('HR', excOpenHR, T.lu.exc.sum, X.exc, [hak]) +
        det('HRL', listOpenHR, X.sum, X.list, [a('https://www.hak.hr/', 'hak.hr'), a('https://crolibertas.hr/', 'crolibertas.hr'), a('https://www.promet-info.hr/', 'promet-info.hr')]);
    }
  }
  // Bulgarije: alleen bekendgemaakte tijden rond feestdagen, in Bulgaarse tijd
  const bgB = SRC.BG.d && SRC.BG.d.ban;
  let bgExc = '';
  if (bgB && T.bg && T.pl && T.lu && (cc === 'BG' || (cc === 'all' && (bgB.now.length || bgB.next)))) {
    const B = T.lu.ban, X = T.bg, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    const dayBG = iso => new Date(iso).toLocaleString(T.locale, {timeZone:'Europe/Sofia', weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
    const row = (p, txt) => `${txt} (${esc(X[p.k])})`;
    lines.push(`<b>${esc(X.title)}</b> ` + ([...bgB.now.map(p => row(p, `<strong>${esc(B.now(dayBG(p.en)))}</strong>`)), ...(bgB.next ? [row(bgB.next, esc(B.next(dayBG(bgB.next.st), dayBG(bgB.next.en))))] : [])].join(' · ') || esc(X.none)));
    on = on || !!bgB.now.length;
    if (cc === 'BG') {
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      const det = (c, open, sum, l, links) => `<details class="exc" data-c="${c}"${open ? ' open' : ''}><summary>${esc(sum)}</summary><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${links.join(' · ')}</details>`;
      const api = a('https://www.api.bg/', 'api.bg');
      bgExc = det('BGR', roadsOpenBG, X.roadsT, X.roads, [api, a('https://traffic.api.bg/', 'traffic.api.bg')]) + det('BG', excOpenBG, T.lu.exc.sum, X.exc, [api]) +
        det('BGL', listOpenBG, X.sum, X.list, [a('https://traffic.api.bg/', 'traffic.api.bg'), a('https://bgtoll.bg/', 'bgtoll.bg')]);
    }
  }
  // Griekenland: tijden uit het jaarlijkse besluit, in Griekse tijd
  const grB = SRC.GR.d && SRC.GR.d.ban;
  let grExc = '';
  if (grB && T.gr && T.pl && T.lu && (cc === 'GR' || (cc === 'all' && (grB.now.length || grB.next)))) {
    const B = T.lu.ban, X = T.gr, a = (href, txt) => `<a href="${href}" target="_blank" rel="noopener">${esc(txt)} ↗</a>`;
    const dayGR = iso => new Date(iso).toLocaleString(T.locale, {timeZone:'Europe/Athens', weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
    const row = (p, txt) => `${txt} (${esc(X[p.k])})`;
    lines.push(`<b>${esc(X.title)}</b> ` + ([...grB.now.map(p => row(p, `<strong>${esc(B.now(dayGR(p.en)))}</strong>`)), ...(grB.next ? [row(grB.next, esc(B.next(dayGR(grB.next.st), dayGR(grB.next.en))))] : [])].join(' · ') || esc(X.none)));
    on = on || !!grB.now.length;
    if (cc === 'GR') {
      lines.push(esc(X.scope), `<b>${esc(T.pl.tollT)}</b> ${esc(X.toll)}`);
      const det = (c, open, sum, l, links) => `<details class="exc" data-c="${c}"${open ? ' open' : ''}><summary>${esc(sum)}</summary><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${links.join(' · ')}</details>`;
      const fek = a('https://ofae.gr/media/documents/2026/02/19/Metra_periorismou_kuklophorias_phortegon_autokineton_se_tmemata_ton_autokinetodromon_kai_ethnikon_odon_kata_te_diarkeia_tou_etous_2026_sten_Ellada.pdf', 'ΦΕΚ Β΄ 912/2026 (ofae.gr)');
      grExc = det('GRR', roadsOpenGR, X.roadsT, X.roads, [fek]) + det('GR', excOpenGR, T.lu.exc.sum, X.exc, [fek]) +
        det('GRL', listOpenGR, X.sum, X.list, [a('https://api.et.gr/apiLAW/1/2025/5209/pdf', 'ν. 5209/2025 (et.gr)'), a('https://www.aodos.gr/', 'aodos.gr')]);
    }
  }
  // Tol in de landen zonder eigen blok met tol hierboven (T.tol; vaste tekst zonder prijzen, ook in tol.json voor andere apps)
  const TOL = {NL:['https://www.vrachtwagenheffing.nl/', 'vrachtwagenheffing.nl'], DE:['https://www.toll-collect.de/', 'toll-collect.de'], BE:['https://www.viapass.be/', 'viapass.be'], FR:['https://www.autoroutes.fr/', 'autoroutes.fr'], AT:['https://www.go-maut.at/', 'go-maut.at'], LU:['https://www.eurovignettes.eu/', 'eurovignettes.eu'], CH:['https://www.bazg.admin.ch/de/schwerverkehrsabgabe-lsva', 'bazg.admin.ch'], IT:['https://www.autostrade.it/', 'autostrade.it'], ES:['https://www.transportes.gob.es/', 'transportes.gob.es'], PT:['https://www.portugaltolls.com/', 'portugaltolls.com']};
  const tolCC = cc === 'WAL' ? 'BE' : cc;
  if (T.tol && T.pl && TOL[tolCC]) lines.push(`<b>${esc(T.pl.tollT)}</b> ${esc(T.tol[tolCC])} <a href="${TOL[tolCC][0]}" target="_blank" rel="noopener">${esc(TOL[tolCC][1])} ↗</a>`);
  const speed = speedTable();
  if (!lines.length && !speed) { el.hidden = true; return; }
  el.innerHTML = lines.join('<br>') + speed + luExc + chExc + itExc + esExc + ptExc + dkExc + plExc + czExc + seExc + noExc + gbExc + ltExc + lvExc + eeExc + fiExc + skExc + siExc + huExc + roExc + hrExc + bgExc + grExc + rsExc + ieExc;
  for (const d of el.querySelectorAll('details.exc')) d.addEventListener('toggle', () => { if (d.dataset.c === 'SPD') speedOpen = d.open; else if (d.dataset.c === 'IE') listOpenIE = d.open; else if (d.dataset.c === 'CH') excOpenCH = d.open; else if (d.dataset.c === 'IT') excOpenIT = d.open; else if (d.dataset.c === 'ES') excOpenES = d.open; else if (d.dataset.c === 'ESL') listOpenES = d.open; else if (d.dataset.c === 'PT') listOpenPT = d.open; else if (d.dataset.c === 'DK') listOpenDK = d.open; else if (d.dataset.c === 'PL') excOpenPL = d.open; else if (d.dataset.c === 'PLL') listOpenPL = d.open; else if (d.dataset.c === 'CZ') excOpenCZ = d.open; else if (d.dataset.c === 'CZL') listOpenCZ = d.open; else if (d.dataset.c === 'SE') listOpenSE = d.open; else if (d.dataset.c === 'NO') listOpenNO = d.open; else if (d.dataset.c === 'GB') listOpenGB = d.open; else if (d.dataset.c === 'LT') listOpenLT = d.open; else if (d.dataset.c === 'LV') listOpenLV = d.open; else if (d.dataset.c === 'EE') listOpenEE = d.open; else if (d.dataset.c === 'FI') listOpenFI = d.open; else if (d.dataset.c === 'SK') excOpenSK = d.open; else if (d.dataset.c === 'SKL') listOpenSK = d.open; else if (d.dataset.c === 'SI') excOpenSI = d.open; else if (d.dataset.c === 'SIL') listOpenSI = d.open; else if (d.dataset.c === 'HU') excOpenHU = d.open; else if (d.dataset.c === 'HUL') listOpenHU = d.open; else if (d.dataset.c === 'RO') excOpenRO = d.open; else if (d.dataset.c === 'ROL') listOpenRO = d.open; else if (d.dataset.c === 'ROR') roadsOpenRO = d.open; else if (d.dataset.c === 'HR') excOpenHR = d.open; else if (d.dataset.c === 'HRL') listOpenHR = d.open; else if (d.dataset.c === 'HRR') roadsOpenHR = d.open; else if (d.dataset.c === 'BG') excOpenBG = d.open; else if (d.dataset.c === 'GR') excOpenGR = d.open; else if (d.dataset.c === 'GRL') listOpenGR = d.open; else if (d.dataset.c === 'GRR') roadsOpenGR = d.open; else if (d.dataset.c === 'RS') listOpenRS = d.open; else if (d.dataset.c === 'BGL') listOpenBG = d.open; else if (d.dataset.c === 'BGR') roadsOpenBG = d.open; else excOpen = d.open; });
  el.classList.toggle('on', on);
  el.hidden = false;
}

// list
let tab = 'files';
const hw = document.getElementById('hw');
try { hw.checked = localStorage.getItem('fw-hw') === '1'; const t = localStorage.getItem('fw-tab'); if (['files','inc','dicht','lorry'].includes(t)) tab = t; } catch(e) {}
function rowFile(f){
  const min = Math.round(f.delay/60);
  const extra = f.ns ? `${f.cs} ${T.kmh} (${T.normal} ${f.ns})` : fileExtra(f);
  return `<li tabindex="0" data-k="${f.k}"><div class="big${min>=5?' hot':''}"${f.dt ? ' style="font-size:18px"' : ''}>${f.nd ? '–' : f.dt ? esc(f.dt) : (f.est ? '≈' : '+') + min}<small>${f.nd ? '' : 'min'}</small></div><div class="t">${roadTag(f.road)}${esc(clean(placeName(f)))}</div><div class="m">${(f.nd || f.dt) && !f.len ? '' : km(f.len) + ' km · '}${esc(extra)}${f.cause ? ' · ' + esc(tw(f.cause)) : ''}</div></li>`;
}
function rowInc(x){
  const since = x.info === 'dose' ? T.at.doseShort : x.info === 'lueg' ? T.at.luegShort : x.info ? T.winterShort : x.st ? T.sinceShort + ' ' + fmtDT(x.st) : '';
  const until = x.en ? T.until + ' ' + fmtDT(x.en) : '';
  return `<li tabindex="0" data-k="${x.k}"><div class="big" style="font-size:15px">${esc(x.st ? fmtT(x.st) : '')}<small>${esc(x.st ? new Date(x.st).toLocaleDateString(T.locale,{...tz,day:'numeric',month:'short'}) : '')}</small></div><div class="t">${roadTag(x.road)}${esc(w(x.sub || x.t))}</div>${x.name ? `<div class="m">${esc(placeName(x))}</div>` : ''}<div class="m">${esc([x.both ? T.bothShort : '', tw(x.cause), ...extras(x), tw(x.com), x.slip ? T.slipShort : ''].filter(Boolean).join(' · '))}</div><div class="m">${esc([since, until].filter(Boolean).join(' '))}</div></li>`;
}
function render(){
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', b.id === 't-'+tab);
  let items = groups[tab];
  if (hw.checked) items = items.filter(x => x.road && x.hw !== false);
  if (tab !== 'files') items = items.slice().sort((a,b) => (b.st||'').localeCompare(a.st||''));
  layer.clearLayers();
  for (const k in byKey) delete byKey[k];
  for (const x of items) tab === 'files' ? addFile(x) : addInc(x, tab);
  const list = document.getElementById('list');
  // vrachtwagenparkings (Wallonië, Frankrijk) op de kaart bij het tabblad Vrachtwagen
  if (tab === 'lorry') for (const pk of (D.parkings || []).concat(extraParks)) if (cc === 'all' || cc === pk.cc) addParking(pk);
  showBan();
  list.innerHTML = items.length ? items.map(tab === 'files' ? rowFile : rowInc).join('') : `<p class="empty">${esc(tab !== 'lorry' && cc === 'WAL' ? T.noLiveWAL : tab !== 'lorry' && cc === 'AT' && SRC.AT.d && SRC.AT.d.static ? T.at.noLive : tab !== 'lorry' && cc === 'CH' && SRC.CH.d && SRC.CH.d.static ? T.ch.noLive : tab !== 'lorry' && cc === 'IT' && SRC.IT.d && SRC.IT.d.static ? T.it.noLive : tab !== 'lorry' && cc === 'ES' && SRC.ES.d && SRC.ES.d.static ? T.es.noLive : tab !== 'lorry' && cc === 'PT' ? T.pt.noLive : tab !== 'lorry' && cc === 'CZ' ? T.cz.noLive : tab !== 'lorry' && cc === 'SK' ? T.sk.noLive : tab !== 'lorry' && cc === 'SI' ? T.si.noLive : tab !== 'lorry' && cc === 'RO' ? T.ro.noLive : tab !== 'lorry' && cc === 'HR' ? T.hr.noLive : tab !== 'lorry' && cc === 'BG' ? T.bg.noLive : tab !== 'lorry' && cc === 'IE' ? T.ie.noLive : tab !== 'lorry' && cc === 'RS' && SRC.RS.d && SRC.RS.d.static ? T.rs.noLive : tab === 'files' && cc === 'RS' ? T.rs.nof : tab !== 'lorry' && cc === 'GR' && SRC.GR.d && SRC.GR.d.static ? T.gr.noLive : tab !== 'lorry' && cc === 'HU' && SRC.HU.d && SRC.HU.d.static ? T.hu.noLive : tab === 'files' && cc === 'HU' && !groups.files.length ? T.hu.nof : tab !== 'lorry' && cc === 'DK' && SRC.DK.d && SRC.DK.d.static ? T.dk.noLive : tab !== 'lorry' && cc === 'SE' && SRC.SE.d && SRC.SE.d.static ? T.se.noLive : tab !== 'lorry' && cc === 'GB' && SRC.GB.d && SRC.GB.d.static ? T.gb.noLive : T.empty)}</p>`;
  const s = document.getElementById('sum');
  if (tab === 'files') s.textContent = items.length && items.every(f => f.nd) ? T.newest : T.total(Math.round(items.reduce((a,f)=>a+f.delay,0)/60));
  else s.textContent = T.newest;
  try { localStorage.setItem('fw-tab', tab); localStorage.setItem('fw-hw', hw.checked ? '1' : '0'); } catch(e) {}
}
function focusItem(k){
  const g = byKey[k]; if (!g) return;
  const b = g.getBounds();
  map.flyToBounds(b.pad(0.6), {maxZoom: 13, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.8});
  setTimeout(() => g.openPopup(b.getCenter()), 300);
  if (innerWidth <= 820) document.getElementById('map').scrollIntoView({behavior:'smooth'});
}
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tab = b.id.slice(2); render(); });
hw.addEventListener('change', render);
const list = document.getElementById('list');
list.addEventListener('click', e => { const li = e.target.closest('li[data-k]'); if (li) focusItem(li.dataset.k); });
list.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const li = e.target.closest('li[data-k]'); if (li) { e.preventDefault(); focusItem(li.dataset.k); } } });
async function load(){
  let changed = false;
  await Promise.all(Object.values(SRC).map(async s => {
    try {
      const r = await fetch(s.url + '?t=' + Date.now(), {cache:'no-store'});
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      if (!s.d || d.gen !== s.d.gen) { s.d = d; changed = true; }
    } catch(e) {}
  }));
  if (changed) { merge(); makeGroups(); render(); }
  else if (!D.gen) document.getElementById('when').textContent = T.error;
  age();
}
// landkeuze
const ccSel = document.getElementById('cc');
try { const c = localStorage.getItem('fw-cc'); if (CCS.includes(c)) cc = c; } catch(e) {}
map.fitBounds(BOUNDS[cc]);
ccSel.addEventListener('change', () => {
  cc = ccSel.value;
  try { localStorage.setItem('fw-cc', cc); } catch(e) {}
  map.closePopup();
  map.fitBounds(BOUNDS[cc]);
  showSources();
  if (D.gen) { makeGroups(); render(); }
});
// "Nieuw"-knopje: rood bolletje zolang de bezoeker de nieuwste wijziging (bovenaan in updates.js) nog niet gezien heeft
const UPD = window.UPDATES || [], NEWEST = UPD.length ? UPD[0].id : '';
const updBtn = document.getElementById('upd'), updDlg = document.getElementById('upd-d');
let seen = '';
try { seen = localStorage.getItem('fw-seen') || ''; } catch(e) {}
let prevSeen = seen;
function updLang(){
  const U = UPD_T[lang] || UPD_T.en;
  document.getElementById('upd-l').textContent = U.btn;
  updBtn.classList.toggle('new', !!NEWEST && seen !== NEWEST);
  updBtn.setAttribute('aria-label', U.title + (updBtn.classList.contains('new') ? ' (' + U.unseen + ')' : ''));
  document.getElementById('upd-h').textContent = U.title;
  document.getElementById('upd-close').textContent = U.close;
  document.getElementById('upd-bar-t').textContent = U.bar;
  document.getElementById('upd-reload').textContent = U.reload;
  // nieuw sinds het vorige bezoek: datum in rood
  let fresh = true;
  document.getElementById('upd-list').innerHTML = UPD.map(u => {
    if (u.id === prevSeen) fresh = false;
    const d = new Date(u.d + 'T12:00:00Z').toLocaleDateString(T.locale, {...tz, day:'numeric', month:'long', year:'numeric'});
    return `<li${fresh && prevSeen ? ' class="fresh"' : ''}><time datetime="${esc(u.d)}">${esc(d)}</time>${esc(u[lang] || u.en || u.nl)}</li>`;
  }).join('');
}
updBtn.addEventListener('click', () => {
  if (updDlg.showModal) updDlg.showModal(); else updDlg.setAttribute('open', '');
  seen = NEWEST;
  try { localStorage.setItem('fw-seen', seen); } catch(e) {}
  updBtn.classList.remove('new');
  updBtn.setAttribute('aria-label', (UPD_T[lang] || UPD_T.en).title);
});
updDlg.addEventListener('close', () => { prevSeen = seen; updLang(); });
updDlg.addEventListener('click', e => { if (e.target === updDlg) updDlg.close(); });
document.getElementById('upd-reload').addEventListener('click', () => location.reload());
// Nieuwe versie terwijl de pagina open staat? Elke 10 minuten kijken of er bovenaan updates.js een nieuwe id staat.
async function checkVersion(){
  try {
    const r = await fetch('updates.js?t=' + Date.now(), {cache:'no-store'});
    if (!r.ok) return;
    const m = (await r.text()).match(/id:\s*'([^']+)'/);
    if (m && NEWEST && m[1] !== NEWEST) document.getElementById('upd-bar').classList.add('on');
  } catch(e) {}
}
setInterval(checkVersion, 600000);
// Bronvermelding en uitleg onderaan, en de bronnen in de hoek van de kaart: alleen voor het gekozen land, bij "alle landen" alles.
// Land erbij? Zet het in ATTR en in de lijst hieronder; <p id="note-xx"> in index.html gaat vanzelf mee.
// Namen van bronnen en datasets blijven in hun eigen taal. Landcode '' = altijd tonen (de kaart zelf).
// GDDKiA vraagt het tijdstip van ophalen met tijdzone te vermelden
const plGen = () => SRC.PL.d ? new Date(SRC.PL.d.gen).toLocaleString(T.locale, {timeZone:'Europe/Warsaw', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', timeZoneName:'short'}) : '–';
function showSources(){
  const inSel = c => cc === 'all' || cc === c;
  for (const c in SRC) { const el = document.getElementById(c === 'NL' ? 'note' : 'note-' + c.toLowerCase()); if (el) el.hidden = !inSel(c); }
  // "Hoe het werkt" gaat alleen over de NDW-gegevens
  document.getElementById('how').hidden = document.getElementById('how-list').hidden = !inSel('NL');
  if (attrNow) map.attributionControl.removeAttribution(attrNow);
  attrNow = Object.keys(ATTR).filter(inSel).map(c => ATTR[c]).join(' · ');
  if (attrNow) map.attributionControl.addAttribution(attrNow);
  const a = (href, txt) => `<a href="${href}">${txt}</a>`;
  document.getElementById('source').innerHTML = [
    ['NL', `${esc(T.cc.NL)}: ${a('https://opendata.ndw.nu/', 'NDW open data')} (Nationaal Dataportaal Wegverkeer)`],
    ['DE', `${esc(T.cc.DE)}: ${a('https://verkehr.autobahn.de/o/autobahn/', 'Die Autobahn GmbH des Bundes')}`],
    ['BE', `${esc(T.cc.BE)}: ${a('https://www.verkeerscentrum.be/', 'Verkeerscentrum Vlaanderen')} (Agentschap Wegen en Verkeer)`],
    ['WAL', `${esc(T.cc.WAL)}: Sources des données : ${a('https://geoportail.wallonie.be/', 'Service public de Wallonie (SPW)')} · <em>Aires autoroutières</em> (${a('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}), <em>Plan hiver routes : tronçons sensibles</em>`],
    ['FR', `${esc(T.cc.FR)}: ${a('https://www.bison-fute.gouv.fr/', 'Bison Futé')} · ${a('https://transport.data.gouv.fr/', 'transport.data.gouv.fr')} (${a('https://www.etalab.gouv.fr/licence-ouverte-open-licence/', 'Licence Ouverte 2.0')}): <em>Événements routiers sur le réseau routier national non concédé</em>, <em>Aires de stationnement poids lourds</em>`],
    ['AT', `${esc(T.cc.AT)}: ${a('https://contentportal.asfinag.at/data', 'ASFINAG')} (${a('https://contentportal.asfinag.at/assets/licenses/cc-by-40-asf/de/cc-by-40-asf.html', 'CC BY 4.0 ASFINAG')}): <em>Verkehrsmeldungen zu ungeplanten und sicherheitsrelevanten Ereignissen</em>, <em>Verkehrsmeldungen zu geplanten Ereignissen</em>, <em>Rest-, Commuting and Truck Parking Areas</em> · ${a('https://www.ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10011336&Paragraf=42', 'StVO § 42')} (RIS), ${a('https://www.tirol.gv.at/verkehr/verkehrs-und-seilbahnrecht/lkw-dosierung/', 'Land Tirol')} (<em>Dosierkalender</em>), ${a('https://www.asfinag.at/luegbruecke', 'ASFINAG')} (<em>Fahrkalender Luegbrücke</em>), ${a('https://www.wko.at/transport/fahrverbote', 'WKO')}`],
    ['LU', `${esc(T.cc.LU)}: ${a('https://data.public.lu/fr/organizations/administration-des-ponts-et-chaussees/', 'CITA – Administration des ponts et chaussées')} (data.public.lu, ${a('https://creativecommons.org/publicdomain/zero/1.0/', 'CC0')}): <em>Événements trafic en Datex-II v3.6</em>, <em>Données trafic en DATEX II</em>, <em>Infos parking / Données parking en DATEX II</em>, <em>Les échangeurs sur le réseau autoroutier national</em> · ${a('https://legilux.public.lu/eli/etat/leg/rgd/1997/07/19/n2/consolide/20241223', 'Legilux')} (<em>règlement grand-ducal du 19 juillet 1997</em>, version consolidée 23-12-2024)`],
    ['CH', `${esc(T.cc.CH)}: Datenquelle: ${a('https://opentransportdata.swiss/', 'Verkehrsdaten-Plattform (VDP) ASTRA')} (${a('https://opentransportdata.swiss/de/tac-fedro', 'Nutzungsbedingungen')}): <em>Verkehrsmeldungen</em>, <em>Verkehrszähler</em>, <em>LKW-Parkplätze</em>, <em>RDS-TMC location table</em> · ${a('https://www.fedlex.admin.ch/eli/cc/1962/1364_1409_1420/de', 'Fedlex')} (<em>Verkehrsregelnverordnung VRV, Art. 91 und 91a</em>)`],
    ['IT', `${esc(T.cc.IT)}: Fonte: ${a('https://www.cciss.it/', 'CCISS – Ministero delle Infrastrutture e dei Trasporti')}: <em>Notizie di traffico (RSS)</em>, <em>Aree di sosta e parcheggi (Reg. UE 885/2013)</em> · ${a('https://www.mit.gov.it/', 'MIT')} (<em>D.M. n. 282 dell’11 dicembre 2026, divieti di circolazione 2027</em>) · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} / ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['ES', `${esc(T.cc.ES)}: Fuente: ${a('https://nap.dgt.es/', 'Dirección General de Tráfico (DGT)')} (<em>Incidencias DGT DATEX2 v3.7</em>, <em>Restricciones a la circulación</em>) · ${a('https://datos.gob.es/es/catalogo/a09002970-incidencias-viarias-en-las-carreteras-de-cataluna', 'Servei Català de Trànsit')} (<em>Incidències viàries a les carreteres de Catalunya</em>, Generalitat de Catalunya) · ${a('https://opendata.euskadi.eus/', 'Open Data Euskadi')} (<em>Incidencias de tráfico</em>, Trafikoa, Gobierno Vasco) · BOE: ${a('https://www.boe.es/buscar/act.php?id=BOE-A-2026-1255', 'DGT')}, ${a('https://www.boe.es/buscar/act.php?id=BOE-A-2026-6095', 'Cataluña')}, ${a('https://www.boe.es/buscar/act.php?id=BOE-A-2026-2625', 'País Vasco')}, ${a('https://www.boe.es/buscar/act.php?id=BOE-A-2026-26791', 'Navarra')}`],
    ['PT', `${esc(T.cc.PT)}: Fonte: ${a('https://diariodarepublica.pt/dr/detalhe/decreto-lei/155-a-2026-1153967375', 'Diário da República')} (<em>Decreto-Lei n.º 155-A/2026</em>, <em>Portaria n.º 281/2019</em>, <em>Portaria n.º 163/2021</em>) · ${a('https://www.imt-ip.pt/', 'IMT')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['DK', `${esc(T.cc.DK)}: ${a('https://trafikinfo.dk/', 'Vejdirektoratet')} (<em>Trafikmeldinger</em>, ${a('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}) · ${a('https://vejafgifter.dk/', 'vejafgifter.dk')} · ${a('https://www.retsinformation.dk/eli/lta/2026/588/pdf', 'Retsinformation')} (<em>BEK nr. 588/2026, miljøzoner</em>) · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['PL', `${esc(T.cc.PL)}: ${a('https://kpd.gddkia.gov.pl/', 'Krajowy Punkt Dostępowy GDDKiA')} (<span id="pl-gen">${esc(plGen())}</span>). ${esc(T.pl.src)} ${a('https://kpd.gddkia.gov.pl/index.php/en/data-reuse-conditions', 'Data reuse conditions')} · ${a('https://api.sejm.gov.pl/eli/acts/DU/2023/2423/text.pdf', 'Dz.U. 2023 poz. 2423')}, ${a('https://eli.gov.pl/eli/DU/2026/1110/ogl', 'Dz.U. 2026 poz. 1110')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['CZ', `${esc(T.cc.CZ)}: ${a('https://www.zakonyprolidi.cz/cs/2000-361#p43', 'Zákon č. 361/2000 Sb.')}, ${a('https://www.zakonyprolidi.cz/cs/2000-245', 'Zákon č. 245/2000 Sb.')} · ${a('https://myto.gov.cz/en', 'myto.gov.cz')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['SE', `${esc(T.cc.SE)}: ${a('https://www.trafikverket.se/e-tjanster/trafikverkets-oppna-api-for-trafikinformation/', 'Trafikverket')} (<em>öppna API för trafikinformation</em>, ${a('https://creativecommons.org/publicdomain/zero/1.0/', 'CC0')}) · ${a('https://data.riksdagen.se/dokument/sfs-1997-1137.text', 'Lag (1997:1137) om vägavgift')} · ${a('https://www.transportstyrelsen.se/', 'Transportstyrelsen')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['NO', `${esc(T.cc.NO)}: ${a('https://www.vegvesen.no/en/fag/technology/open-data/a-selection-of-open-data/datex/what-is-datex/', 'Statens vegvesen')} (<em>DATEX, NVDB</em>, ${a('https://data.norge.no/nlod/en/2.0', 'NLOD 2.0')})`],
    // deze zin is verplicht volgens de voorwaarden van National Highways: letterlijk laten staan, zonder logo
    ['GB', `${esc(T.cc.GB)}: ${a('https://developer.data.nationalhighways.co.uk/terms', 'Powered by National Highways\' Transport Data Feeds')} · ${a('https://traffic.wales/', 'Traffic Wales')} (&copy; Crown copyright), ${a('https://trafficwatchni.com/', 'TrafficwatchNI')} (DfI Traffic Information and Control Centre, ${a('https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', 'Open Government Licence')}) · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['LT', `${esc(T.cc.LT)}: ${a('https://eismoinfo.lt/', 'AB „Via Lietuva“')} (<em>eismoinfo.lt, atviri duomenys</em>) · ${a('https://vialietuva.lt/en/via-toll-en', 'Via Toll')} · ${a('https://trans.info/lt/nauji-reikalavimai-sunkvezimiu-vairuotojams-ka-reikia-zinoti-nuo-2027-m-518785', 'trans.info')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['LV', `${esc(T.cc.LV)}: VSIA „Latvijas Valsts ceļi“ (CC0), <em>Source: ${a('https://www.transportdata.gov.lv/', 'transportdata.gov.lv')} – National Access Point for Transport Sector Information</em> · ${a('https://www.lvvignette.eu/', 'lvvignette.eu')} · ${a('https://likumi.lv/', 'likumi.lv')} · ${a('https://www.riga.lv/', 'riga.lv')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    // de link naar Tark Tee en Transpordiamet is verplicht volgens hun voorwaarden (punt 3.3.4)
    ['EE', `${esc(T.cc.EE)}: ${a('https://tarktee.ee/', 'Tark Tee / Smart Road')} (${a('https://tarktee.ee/#/en/datex', 'DATEX II')}), ${a('https://www.transpordiamet.ee/', 'Transpordiamet')} · ${a('https://teetasu.ee/', 'teetasu.ee')} · ${a('https://www.riigiteataja.ee/', 'Riigi Teataja')} · ${a('https://www.emta.ee/en/news/estonian-russian-road-border-crossing-points-will-be-closed-1-december-2026', 'emta.ee')} · ${a('https://www.tallinn.ee/en/heavy-transport', 'tallinn.ee')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    // Fintraffic vraagt deze regel, met een link naar de licentie, en te melden dat de gegevens bewerkt zijn (staat in noteFI)
    ['FI', `${esc(T.cc.FI)}: Source: ${a('https://www.digitraffic.fi/en/', 'Fintraffic / digitraffic.fi')}, license ${a('https://creativecommons.org/licenses/by/4.0/', 'CC 4.0 BY')} · ${a('https://www.finlex.fi/fi/lainsaadanto/2018/729', 'Tieliikennelaki 729/2018')} (Finlex) · ${a('https://hel.fi/en/business-and-work/apply-for-permits-and-facilities/special-heavy-traffic-permit-for-helsinki-city-centre', 'hel.fi')} · ${a('https://tulli.fi/en/-/border-crossing-points-on-the-eastern-border-to-remain-closed-until-further-notice', 'tulli.fi')} · ${a('https://dhl-freight-connections.com/en/business/truck-driving-bans-easter-2026/', 'DHL Freight')} · ${a('https://www.freightlink.co.uk/knowledge/country-guides/finland', 'Freightlink')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['SK', `${esc(T.cc.SK)}: ${a('https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2009/8/', 'Zákon č. 8/2009 Z. z.')}, ${a('https://www.epi.sk/zz/2026-131/znenie-20260901', 'Zákon č. 131/2026 Z. z.')} · ${a('https://www.emyto.sk/en/changes-1-january-2027', 'emyto.sk')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['SI', `${esc(T.cc.SI)}: ${a('https://promet.si/en/general-limitations', 'promet.si')} · ${a('https://tax-fin-lex.si/dokument/podrobnosti/391503ad-886a-4f27-8119-3f0daca48afa', 'Odredba o omejitvi prometa')} · ${a('https://pisrs.si/pregledPredpisa?id=ZAKO5793', 'ZPrCP (PISRS)')} · ${a('https://www.darsgo.si/', 'DarsGo')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['HU', `${esc(T.cc.HU)}: ${a('https://napportal.kozut.hu/', 'Magyar Közút – Útinform')} (DATEX II) · ${a('https://njt.jog.gov.hu/jogszabaly/2008-190-20-22', '190/2008. (VII. 29.) Korm. rendelet')}, ${a('https://njt.jog.gov.hu/jogszabaly/1975-1-20-24', 'KRESZ')}, ${a('https://njt.hu/jogszabaly/2013-67-00-00', '2013. évi LXVII. törvény')} (Nemzeti Jogszabálytár) · ${a('https://hu-go.hu/', 'HU-GO')} · ${a('https://bireg.gov.hu/info/en/index.html', 'BIREG')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['RO', `${esc(T.cc.RO)}: ${a('https://legislatie.just.ro/Public/DetaliiDocument/208692', 'Ordin 1249/132/2018')} (${a('https://www.euload.com/legis/legis.511.php', 'euload.com')}) · ${a('https://legislatie.just.ro/Public/DetaliiDocument/255405', 'Legea 134/2022')}, ${a('https://legislatie.just.ro/Public/DetaliiDocument/272230', 'Legea 226/2023')}, ${a('https://legislatie.just.ro/Public/DetaliiDocument/130085', 'Legea 161/2011')} (Portal Legislativ) · ${a('https://www.economica.net/transportatori-autorizatii-dn1_1000523.html', 'economica.net')} (DN1) · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['HR', `${esc(T.cc.HR)}: ${a('https://www.hak.hr/info/korisne-informacije/zabrane-za-teretna-vozila/', 'Naredba o ograničenju prometa na cestama')} (HAK) · ${a('https://narodne-novine.nn.hr/eli/sluzbeni/2025/156/2346', 'Zakon o naplati cestarine')}, ${a('https://narodne-novine.nn.hr/eli/sluzbeni/2008/67/2224', 'Zakon o sigurnosti prometa na cestama')} (Narodne novine) · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['BG', `${esc(T.cc.BG)}: ${a('https://www.focus-news.net/novini/Bylgaria/Ogranichavat-dvizhenieto-na-kamioni-po-magistralite-okolo-Nova-godina-3078764', 'АПИ, 29-12-2026 (focus-news.net)')}, ${a('https://pirinsko.com/pri-oficialni-praznici-prez-2026-g-v-pikovite-chasove-shte-se-ogranichava-dvijenieto-na-tejkotovarnite-kamioni-nad-12-t-po-am-trakiq-am-hemus-i-am-struma-174772/', 'АПИ, 2026 (pirinsko.com)')} · ${a('https://iisda.government.bg/adm_services/service_regulatory_file/39280_295023', 'Закон за движението по пътищата')} · ${a('https://bgtoll.bg/dokumenti/tol-taksa', 'bgtoll.bg')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['GR', `${esc(T.cc.GR)}: ${a('https://data.nap.gov.gr/', 'data.nap.gov.gr')}: ${a('https://www.aodos.gr/', 'Attiki Odos')} (${a('https://opendatacommons.org/licenses/odbl/1-0/', 'ODbL 1.0')}), Hellastron (${a('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}) · ${a('https://ofae.gr/media/documents/2026/02/19/Metra_periorismou_kuklophorias_phortegon_autokineton_se_tmemata_ton_autokinetodromon_kai_ethnikon_odon_kata_te_diarkeia_tou_etous_2026_sten_Ellada.pdf', 'ΦΕΚ Β΄ 912/18-2-2026')} · ${a('https://api.et.gr/apiLAW/1/2025/5209/pdf', 'ν. 5209/2025')}`],
    ['IE', `${esc(T.cc.IE)}: ${a('https://www.irishstatutebook.ie/eli/2022/si/255', 'S.I. 255/2022')}, ${a('https://www.irishstatutebook.ie/eli/2008/si/366', 'S.I. 366/2008')}, ${a('https://www.irishstatutebook.ie/2012/en/si/0074.html', 'S.I. 74/2012')} · ${a('https://www.dublincity.ie/residential/transportation/hgv-management/how-apply-heavy-goods-vehicle-permits', 'Dublin City Council')} · ${a('https://dublintunnel.ie/information-for-hauliers/', 'Dublin Tunnel')} · ${a('https://www.tii.ie/en/roads-tolling/tolling-information/tolling-faqs/', 'Transport Infrastructure Ireland')} (${a('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}) · ${a('https://onyxtms.com/en/blog/truck-driving-bans-europe/', 'onyxtms.com')}, ${a('https://cargonda.com/en/truck-driving-bans', 'cargonda.com')}, ${a('https://trans.info/en/dublin-hgv-permit-blind-spot-safety-systems-2027-517730', 'trans.info')} · &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (ODbL), ${a('https://overturemaps.org/', 'Overture Maps Foundation')}`],
    ['RS', `${esc(T.cc.RS)}: ${a('https://www.pravno-informacioni-sistem.rs/viewAct/8b57d1e9-9b34-4fa0-9693-7ceb6da65486', 'Zakon o bezbednosti saobraćaja na putevima')}, ${a('https://www.pravno-informacioni-sistem.rs/viewAct/8301fae0-6c3f-46d0-94c7-03d64234dca1', 'Zakon o naknadama za korišćenje javnih dobara')} · ${a('https://www.putevi-srbije.rs/stanje/mapa_radova_1.html', '„Putevi Srbije“ d.o.o.')} · ${a('https://onyxtms.com/en/blog/truck-driving-bans-europe/', 'onyxtms.com')} · ${a('https://m.hak.hr/stanje.asp?id=2', 'HAK')} · ${a('https://cpc.rs/obavezna-oprema-u-teretnim-vozilima/', 'cpc.rs (AMSS)')}`],
    ['BE', `${esc(T.srcGeo)}: ${a('https://www.vlaanderen.be/datavindplaats/catalogus/referentiepunten-langs-de-genummerde-wegen', 'Agentschap Wegen en Verkeer (referentiepunten)')}, ${a('https://www.naturalearthdata.com/', 'Natural Earth')}, &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}`],
    ['', `${esc(T.srcMap)}: &copy; ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}`]
  ].filter(([c]) => !c || inSel(c)).map(([, x]) => `<li>${x}</li>`).join('');
}
// taal: vaste teksten en taalkeuze
const sel = document.getElementById('lang');
sel.innerHTML = LANGS.map(c => `<option value="${c}" lang="${c}">${esc(I18N[c].name)}</option>`).join('');
function applyLang(){
  T = I18N[lang];
  sel.value = lang;
  document.documentElement.lang = lang;
  document.title = T.doc;
  document.getElementById('lang-l').textContent = T.lang;
  sel.setAttribute('aria-label', T.lang);
  document.getElementById('map').setAttribute('aria-label', T.map);
  for (const g of ['files','inc','dicht','lorry']) document.getElementById('l-'+g).innerHTML = T.tabs[g];
  document.getElementById('hw-l').textContent = T.hw;
  document.getElementById('cc-l').textContent = T.ccLabel;
  ccSel.innerHTML = CCS.map(c => `<option value="${c}">${esc(T.cc[c])}</option>`).join('');
  ccSel.value = cc;
  document.getElementById('note-de').textContent = T.noteDE;
  document.getElementById('note-be').textContent = T.noteBE;
  document.getElementById('note-wal').textContent = T.noteWAL;
  document.getElementById('note-fr').textContent = T.noteFR;
  document.getElementById('note-at').textContent = T.noteAT;
  document.getElementById('note-lu').textContent = T.noteLU || '';
  document.getElementById('note-ch').textContent = T.noteCH || '';
  document.getElementById('note-it').textContent = T.noteIT || '';
  document.getElementById('note-es').textContent = T.noteES || '';
  document.getElementById('note-pt').textContent = T.notePT || '';
  document.getElementById('note-dk').textContent = T.noteDK || '';
  document.getElementById('note-pl').textContent = T.notePL || '';
  document.getElementById('note-cz').textContent = T.noteCZ || '';
  document.getElementById('note-se').textContent = T.noteSE || '';
  document.getElementById('note-no').textContent = T.noteNO || '';
  document.getElementById('note-gb').textContent = T.noteGB || '';
  document.getElementById('note-lt').textContent = T.noteLT || '';
  document.getElementById('note-lv').textContent = T.noteLV || '';
  document.getElementById('note-ee').textContent = T.noteEE || '';
  document.getElementById('note-fi').textContent = T.noteFI || '';
  document.getElementById('note-sk').textContent = T.noteSK || '';
  document.getElementById('note-si').textContent = T.noteSI || '';
  document.getElementById('note-hu').textContent = T.noteHU || '';
  document.getElementById('note-ro').textContent = T.noteRO || '';
  document.getElementById('note-hr').textContent = T.noteHR || '';
  document.getElementById('note-bg').textContent = T.noteBG || '';
  document.getElementById('note-gr').textContent = T.noteGR || '';
  document.getElementById('note-rs').textContent = T.noteRS || '';
  document.getElementById('note-ie').textContent = T.noteIE || '';
  document.getElementById('note').textContent = T.note;
  document.getElementById('how').textContent = T.how;
  document.getElementById('how-list').innerHTML = T.howList.map(x => `<li>${x}</li>`).join('');
  document.getElementById('disc').textContent = T.disclaimer;
  document.getElementById('src-h').textContent = T.srcH;
  showSources();
  updLang();
  if (D.gen) { makeGroups(); render(); } else document.getElementById('when').textContent = T.loading;
}
sel.addEventListener('change', () => {
  lang = sel.value;
  try { localStorage.setItem('fw-lang', lang); } catch(e) {}
  map.closePopup();
  applyLang();
});
applyLang();
load();
loadParks();
setInterval(load, 120000);
}
