{
let D = {gen:'', files:[], inc:[]};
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
const tz = {timeZone:'Europe/Amsterdam'};
const fmtT = iso => new Date(iso).toLocaleTimeString(T.locale, {...tz, hour:'2-digit', minute:'2-digit'});
const fmtD = iso => new Date(iso).toLocaleDateString(T.locale, {...tz, weekday:'long', day:'numeric', month:'long'});
const fmtDT = iso => new Date(iso).toLocaleString(T.locale, {...tz, day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
const clean = s => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const roadTag = r => r ? `<span class="road${r[0]==='N'?' n':''}">${esc(r)}</span>` : '';

let groups = {};
function makeGroups(){
groups = {
  files: D.files.map((f,i) => ({...f, k:'f'+i})),
  inc: D.inc.filter(x => ['Ongeval','Gestrand voertuig','File / stilstaand verkeer','Obstakel op de weg'].includes(x.t)),
  dicht: D.inc.filter(x => x.t === 'Afsluiting' && !x.lorry),
  lorry: D.inc.filter(x => x.lorry)
};
['inc','dicht','lorry'].forEach(g => groups[g].forEach((x,i) => x.k = g+i));
const nFiles = groups.files.length;
document.getElementById('title').innerHTML = T.title(nFiles, groups.inc.length);
for (const g in groups) document.getElementById('c-'+g).textContent = groups[g].length;
age();
}
function age(){
  if (!D.gen) return;
  const min = Math.round((Date.now() - Date.parse(D.gen)) / 60000);
  const el = document.getElementById('when');
  const old = min > 30;
  el.innerHTML = `${esc(T.stand)} <strong>${esc(fmtD(D.gen))}, ${esc(fmtT(D.gen))}</strong> (${esc(min <= 1 ? T.now : T.ago(min))})${old ? ` · <span class="tag">${esc(T.old)}</span>` : ''} · ${esc(T.counts(groups.lorry.length, groups.dicht.length))}`;
}

// map
const map = L.map('map', {preferCanvas:true, zoomSnap:0.25, attributionControl:true}).fitBounds([[50.75,3.36],[53.55,7.23]]);
map.attributionControl.setPrefix('').addAttribution('NDW');
const css = getComputedStyle(document.documentElement);
const col = n => css.getPropertyValue(n).trim() || '#ccc';
const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, className: dark ? 'tiles dark' : 'tiles', attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);

// Landen waarvan we gegevens hebben: lichtblauw op de kaart. Land erbij? Zet de landcode hier (bestand staat in landen/).
const COUNTRIES = ['NL'];
map.createPane('landen').style.zIndex = 250;
for (const c of COUNTRIES) fetch('landen/' + c + '.json').then(r => r.ok ? r.json() : null).then(rings => {
  if (rings) L.polygon(rings, {pane:'landen', interactive:false, color:'#1565c0', weight:1, opacity:.6, fillColor:'#1e88e5', fillOpacity: dark ? .18 : .14}).addTo(map);
}).catch(() => {});

const layer = L.layerGroup().addTo(map);
const byKey = {};
const RED = '#e4002b';

function fileHtml(f){
  return `<b>${roadTag(f.road)}${esc(clean(f.name))}</b><br>${esc(T.delay(Math.round(f.delay/60), (f.len/1000).toLocaleString(T.locale,{minimumFractionDigits:1,maximumFractionDigits:1})))}<br>${esc(T.speed(f.cs, f.ns, T.kmh))}`;
}
function incHtml(x){
  const parts = [`<b>${roadTag(x.road)}${esc(w(x.sub || x.t))}</b>`];
  if (x.lorry) parts.push(`<span class="tag">${esc(T.lorryOnly)}</span>`);
  if (x.cause) parts.push(esc(w(x.cause)));
  if (x.com) parts.push(esc(w(x.com)));
  if (x.both) parts.push(esc(T.both));
  if (x.slip) parts.push(esc(T.slip));
  parts.push(esc(T.since) + ' ' + esc(x.st ? fmtDT(x.st) : T.unknown) + (x.en ? ' ' + esc(T.until) + ' ' + esc(fmtDT(x.en)) : ''));
  return parts.join('<br>');
}
function addFile(f){
  const ls = [];
  for (const s of f.segs) {
    const heavy = s.c < s.n * 0.4;
    ls.push(L.polyline(s.p, {color: heavy ? RED : '#f2849a', weight: heavy ? 6 : 5, opacity:.95}));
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

// list
let tab = 'files';
const hw = document.getElementById('hw');
try { hw.checked = localStorage.getItem('fw-hw') === '1'; const t = localStorage.getItem('fw-tab'); if (['files','inc','dicht','lorry'].includes(t)) tab = t; } catch(e) {}
function rowFile(f){
  const min = Math.round(f.delay/60);
  return `<li tabindex="0" data-k="${f.k}"><div class="big${min>=5?' hot':''}">+${min}<small>min</small></div><div class="t">${roadTag(f.road)}${esc(clean(f.name))}</div><div class="m">${(f.len/1000).toLocaleString(T.locale,{minimumFractionDigits:1,maximumFractionDigits:1})} km · ${f.cs} ${T.kmh} (${esc(T.normal)} ${f.ns})</div></li>`;
}
function rowInc(x){
  const since = x.st ? T.sinceShort + ' ' + fmtDT(x.st) : '';
  const until = x.en ? T.until + ' ' + fmtDT(x.en) : '';
  return `<li tabindex="0" data-k="${x.k}"><div class="big" style="font-size:15px">${esc(x.st ? fmtT(x.st) : '')}<small>${esc(x.st ? new Date(x.st).toLocaleDateString(T.locale,{...tz,day:'numeric',month:'short'}) : '')}</small></div><div class="t">${roadTag(x.road)}${esc(w(x.sub || x.t))}</div><div class="m">${esc([x.both ? T.bothShort : '', w(x.cause), w(x.com), x.slip ? T.slipShort : ''].filter(Boolean).join(' · '))}</div><div class="m">${esc([since, until].filter(Boolean).join(' '))}</div></li>`;
}
function render(){
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', b.id === 't-'+tab);
  let items = groups[tab];
  if (hw.checked) items = items.filter(x => x.road);
  if (tab !== 'files') items = items.slice().sort((a,b) => (b.st||'').localeCompare(a.st||''));
  layer.clearLayers();
  for (const k in byKey) delete byKey[k];
  for (const x of items) tab === 'files' ? addFile(x) : addInc(x, tab);
  const list = document.getElementById('list');
  list.innerHTML = items.length ? items.map(tab === 'files' ? rowFile : rowInc).join('') : `<p class="empty">${esc(T.empty)}</p>`;
  const s = document.getElementById('sum');
  if (tab === 'files') s.textContent = T.total(Math.round(items.reduce((a,f)=>a+f.delay,0)/60));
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
  try {
    const r = await fetch('data.json?t=' + Date.now(), {cache:'no-store'});
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    if (d.gen !== D.gen) { D = d; makeGroups(); render(); }
  } catch(e) { if (!D.gen) document.getElementById('when').textContent = T.error; }
  age();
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
  document.getElementById('note').textContent = T.note;
  document.getElementById('how').textContent = T.how;
  document.getElementById('how-list').innerHTML = T.howList.map(x => `<li>${x}</li>`).join('');
  document.getElementById('source').innerHTML = T.source;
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
setInterval(load, 120000);
}
