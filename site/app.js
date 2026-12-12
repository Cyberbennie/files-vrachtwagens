{
let D = {gen:'', files:[], inc:[]};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tz = {timeZone:'Europe/Amsterdam'};
const fmtT = iso => new Date(iso).toLocaleTimeString('nl-NL', {...tz, hour:'2-digit', minute:'2-digit'});
const fmtD = iso => new Date(iso).toLocaleDateString('nl-NL', {...tz, weekday:'long', day:'numeric', month:'long'});
const fmtDT = iso => new Date(iso).toLocaleString('nl-NL', {...tz, day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
const clean = s => s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const roadTag = r => r ? `<span class="road${r[0]==='N'?' n':''}">${esc(r)}</span>` : '';

let groups = {};
function makeGroups(){
groups = {
  files: D.files.map((f,i) => ({...f, k:'f'+i})),
  inc: D.inc.filter(x => ['Ongeval','Gestrand voertuig','File / stilstaand verkeer','Obstakel op de weg'].includes(x.t)),
  dicht: D.inc.filter(x => x.t === 'Afsluiting' && !x.lorry),
  lorry: D.inc.filter((x,i,arr) => x.lorry && arr.findIndex(y => y.lorry && y.st===x.st && y.sub===x.sub && y.p[0]===x.p[0] && y.p[1]===x.p[1]) === i)
};
['inc','dicht','lorry'].forEach(g => groups[g].forEach((x,i) => x.k = g+i));
const nFiles = groups.files.length;
document.getElementById('title').innerHTML = `<b>${nFiles}</b> files en <b>${groups.inc.length}</b> meldingen van ongeval of pech`;
for (const g in groups) document.getElementById('c-'+g).textContent = groups[g].length;
age();
}
function age(){
  if (!D.gen) return;
  const min = Math.round((Date.now() - Date.parse(D.gen)) / 60000);
  const el = document.getElementById('when');
  const old = min > 30;
  el.innerHTML = `Stand van <strong>${esc(fmtD(D.gen))}, ${esc(fmtT(D.gen))}</strong> (${min <= 1 ? 'net' : min + ' min'} geleden)${old ? ' · <span class="tag">let op: gegevens zijn niet actueel</span>' : ''} · ${groups.lorry.length} afsluitingen alleen voor vrachtwagens · ${groups.dicht.length} wegen of rijbanen dicht`;
}

// map
const map = L.map('map', {preferCanvas:true, zoomSnap:0.25, attributionControl:true}).fitBounds([[50.75,3.36],[53.55,7.23]]);
map.attributionControl.setPrefix('').addAttribution('NDW');
const css = getComputedStyle(document.documentElement);
const col = n => css.getPropertyValue(n).trim() || '#ccc';
const dark = document.documentElement.dataset.theme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, className: dark ? 'tiles dark' : 'tiles', attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);

const layer = L.layerGroup().addTo(map);
const byKey = {};
const RED = '#e4002b';

function fileHtml(f){
  return `<b>${roadTag(f.road)}${esc(clean(f.name))}</b><br>+${Math.round(f.delay/60)} min vertraging over ${(f.len/1000).toFixed(1)} km<br>Rijdt nu ${f.cs} km/u, normaal ${f.ns} km/u`;
}
function incHtml(x){
  const parts = [`<b>${roadTag(x.road)}${esc(x.sub || x.t)}</b>`];
  if (x.lorry) parts.push('<span class="tag">Alleen voor vrachtwagens</span>');
  if (x.cause) parts.push(esc(x.cause));
  if (x.com) parts.push(esc(x.com));
  if (x.slip) parts.push('Op een op- of afrit');
  parts.push('Sinds ' + esc(x.st ? fmtDT(x.st) : 'onbekend') + (x.en ? ' tot ' + esc(fmtDT(x.en)) : ''));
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
  return `<li tabindex="0" data-k="${f.k}"><div class="big${min>=5?' hot':''}">+${min}<small>min</small></div><div class="t">${roadTag(f.road)}${esc(clean(f.name))}</div><div class="m">${(f.len/1000).toFixed(1)} km · ${f.cs} km/u (normaal ${f.ns})</div></li>`;
}
function rowInc(x){
  const since = x.st ? 'sinds ' + fmtDT(x.st) : '';
  const until = x.en ? 'tot ' + fmtDT(x.en) : '';
  return `<li tabindex="0" data-k="${x.k}"><div class="big" style="font-size:15px">${esc(x.st ? fmtT(x.st) : '')}<small>${esc(x.st ? new Date(x.st).toLocaleDateString('nl-NL',{...tz,day:'numeric',month:'short'}) : '')}</small></div><div class="t">${roadTag(x.road)}${esc(x.sub || x.t)}</div><div class="m">${esc([x.cause, x.com, x.slip ? 'op- of afrit' : ''].filter(Boolean).join(' · '))}</div><div class="m">${esc([since, until].filter(Boolean).join(' '))}</div></li>`;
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
  list.innerHTML = items.length ? items.map(tab === 'files' ? rowFile : rowInc).join('') : '<p class="empty">Geen meldingen in deze lijst.</p>';
  const s = document.getElementById('sum');
  if (tab === 'files') s.textContent = `Samen +${Math.round(items.reduce((a,f)=>a+f.delay,0)/60)} min · grootste bovenaan`;
  else s.textContent = 'Nieuwste bovenaan';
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
  } catch(e) { if (!D.gen) document.getElementById('when').textContent = 'Kon de gegevens niet laden. Probeer het later opnieuw.'; }
  age();
}
load();
setInterval(load, 120000);
}
