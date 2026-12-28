// Knopje "Tolkast": de chauffeur kiest of er een tolkast in de vrachtwagen zit, en voor welke landen die werkt.
// Alleen de keuze zelf; de rest van de site doet er nog niets mee. Bewaard in deze browser: localStorage fw-tolkast = {"box":true,"cc":["NL","DE"]}.
// Lezen vanuit app.js kan met window.TOLKAST.get(); landnamen komen van de browser (Intl.DisplayNames).
{
// Landen op de site waar je de tol voor vrachtwagens met een kast kunt betalen. Niet in de lijst: landen met een vignet of
// dagheffing (LU, SE, GB, LV, EE) en Finland (geen tol). Land erbij? Zet de landcode hier.
const LANDEN = ['NL', 'DE', 'BE', 'FR', 'AT', 'CH', 'IT', 'ES', 'PT', 'DK', 'PL', 'CZ', 'NO', 'LT'];
const TXT = {
  nl: {btn: 'Tolkast', q: 'Heb je een tolkast in de vrachtwagen?', yes: 'Ja', no: 'Nee', which: 'Voor welke landen?', all: 'Alle landen', save: 'Je keuze blijft bewaard op dit apparaat.'},
  en: {btn: 'Toll box', q: 'Do you have a toll box in your truck?', yes: 'Yes', no: 'No', which: 'For which countries?', all: 'All countries', save: 'Your choice is saved on this device.'},
  de: {btn: 'Mautbox', q: 'Hast du eine Mautbox im Lkw?', yes: 'Ja', no: 'Nein', which: 'Für welche Länder?', all: 'Alle Länder', save: 'Deine Auswahl bleibt auf diesem Gerät gespeichert.'},
  pl: {btn: 'Urządzenie do opłat', q: 'Czy masz w ciężarówce urządzenie do opłat drogowych (OBU)?', yes: 'Tak', no: 'Nie', which: 'W jakich krajach działa?', all: 'Wszystkie kraje', save: 'Wybór zostanie zapisany na tym urządzeniu.'},
  fr: {btn: 'Badge péage', q: 'Avez-vous un boîtier de télépéage dans le camion ?', yes: 'Oui', no: 'Non', which: 'Pour quels pays ?', all: 'Tous les pays', save: 'Votre choix est enregistré sur cet appareil.'},
  lt: {btn: 'Rinkliavos įrenginys', q: 'Ar sunkvežimyje turite kelių rinkliavos įrenginį (OBU)?', yes: 'Taip', no: 'Ne', which: 'Kurioms šalims?', all: 'Visos šalys', save: 'Pasirinkimas išsaugomas šiame įrenginyje.'},
  lv: {btn: 'Ceļa maksas iekārta', q: 'Vai kravas auto ir ceļa maksas iekārta (OBU)?', yes: 'Jā', no: 'Nē', which: 'Kurām valstīm?', all: 'Visas valstis', save: 'Izvēle tiek saglabāta šajā ierīcē.'},
  et: {btn: 'Teemaksuseade', q: 'Kas veokis on teemaksuseade (OBU)?', yes: 'Jah', no: 'Ei', which: 'Milliste riikide jaoks?', all: 'Kõik riigid', save: 'Valik salvestatakse selles seadmes.'},
  cs: {btn: 'Mýtná jednotka', q: 'Máte v kamionu mýtnou jednotku (OBU)?', yes: 'Ano', no: 'Ne', which: 'Pro které země?', all: 'Všechny země', save: 'Volba zůstane uložena v tomto zařízení.'},
  hu: {btn: 'Útdíjfizető egység', q: 'Van útdíjfizető fedélzeti egység (OBU) a kamionban?', yes: 'Igen', no: 'Nem', which: 'Mely országokra?', all: 'Minden ország', save: 'A választást ez az eszköz megjegyzi.'},
  ro: {btn: 'Dispozitiv de taxare', q: 'Ai în camion un dispozitiv pentru taxa de drum (OBU)?', yes: 'Da', no: 'Nu', which: 'Pentru ce țări?', all: 'Toate țările', save: 'Alegerea rămâne salvată pe acest dispozitiv.'},
  bg: {btn: 'Тол устройство', q: 'Имате ли тол устройство (OBU) в камиона?', yes: 'Да', no: 'Не', which: 'За кои държави?', all: 'Всички държави', save: 'Изборът се запазва на това устройство.'}
};
const KEY = 'fw-tolkast';
// box: true = ja, false = nee, null = nog niet gekozen. De landen blijven onthouden als je op Nee zet.
let S = {box: null, cc: []};
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  if (s && typeof s === 'object') S = {box: typeof s.box === 'boolean' ? s.box : null, cc: LANDEN.filter(c => Array.isArray(s.cc) && s.cc.includes(c))};
} catch(e) {}
const el = id => document.getElementById(id);
const btn = el('tk'), dlg = el('tk-d'), all = el('tk-all');
const boxes = () => [...el('tk-list').querySelectorAll('input')];
let U = TXT.en;
function paint(){
  el('tk-l').textContent = U.btn + (S.box === null ? '' : ': ' + (!S.box ? U.no.toLowerCase() : S.cc.length ? S.cc.slice(0, 3).join(', ') + (S.cc.length > 3 ? ' +' + (S.cc.length - 3) : '') : U.yes.toLowerCase()));
  el('tk-yes').checked = S.box === true;
  el('tk-no').checked = S.box === false;
  el('tk-where').hidden = !S.box;
  for (const b of boxes()) b.checked = S.cc.includes(b.value);
  all.checked = S.cc.length === LANDEN.length;
  all.indeterminate = S.cc.length > 0 && !all.checked;
}
function save(){
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) {}
  paint();
}
el('tk-yes').addEventListener('change', () => { S.box = true; save(); });
el('tk-no').addEventListener('change', () => { S.box = false; save(); });
all.addEventListener('change', () => { S.cc = all.checked ? [...LANDEN] : []; save(); });
el('tk-list').addEventListener('change', () => { S.cc = boxes().filter(b => b.checked).map(b => b.value); save(); });
btn.addEventListener('click', () => { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
window.TOLKAST = {
  get: () => ({box: S.box, cc: S.box ? [...S.cc] : []}),
  // door applyLang() in app.js aangeroepen, ook bij het laden
  lang(lang, locale, close){
    U = TXT[lang] || TXT.en;
    let names = null;
    try { names = new Intl.DisplayNames([locale, lang], {type: 'region'}); } catch(e) {}
    const name = c => (names && names.of(c)) || c;
    el('tk-h').textContent = U.btn;
    el('tk-q').textContent = U.q;
    el('tk-yes-l').textContent = U.yes;
    el('tk-no-l').textContent = U.no;
    el('tk-w').textContent = U.which;
    el('tk-all-l').textContent = U.all;
    el('tk-save').textContent = U.save;
    el('tk-close').textContent = close;
    el('tk-list').replaceChildren(...LANDEN.map(c => {
      const l = document.createElement('label'), i = document.createElement('input');
      i.type = 'checkbox'; i.value = c;
      l.append(i, ' ' + name(c));
      return l;
    }));
    paint();
  }
};
}
