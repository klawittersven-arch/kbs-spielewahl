/*
 * Beamer-Seite der Lehrkraft: QR-Code, Live-Balken, Ergebnis mit Siegerauftritt,
 * Gleichstand (Stichwahl oder Los), neue Abstimmung – und die Gesamtwertung über alle
 * Spiele: Ergebnis eintragen, Rangliste mit Verlauf, Siegerehrung auf dem Treppchen.
 * Alles Wichtige liegt beim Server; die Seite fragt den Stand jede Sekunde ab (mit der Lehrkraft-PIN).
 */
import { SPIELE, spielZuId } from './spiele.js';
import { clip, el, nameEl, prozent } from './clip.js';

const $ = s => document.querySelector(s);
const ABFRAGE_MS = 1000;
const TROMMEL_MS = 3000;     // etwas kürzer als SPANNUNG_MS: der Beamer zeigt den Sieger zuerst
const PIN_KEY = 'kbs-spielewahl-pin';
const VERDECKT_KEY = 'kbs-spielewahl-verdeckt';
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;

let pin = lesen(PIN_KEY) || '';
let verdeckt = lesen(VERDECKT_KEY) === '1';
let stand = null;
let ansicht = '';          // haupt | trommel | sieg | gleich | leer
let animiert = false;      // Trommelwirbel / Auslosen läuft gerade
let gen = 0;               // verhindert, dass alte Antworten neue überschreiben
let timer = null;
let pinOffen = false;
let spaltenSchluessel = '';
let vorher = {};
let siegSchluessel = '';
let gleichSchluessel = '';

function lesen(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function schreiben(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* egal */ } }
function warte(ms) { return new Promise(r => setTimeout(r, ms)); }

/* ---------- Verbindung ---------- */

async function anfrage(aktion, extra) {
  if (aktion) gen++;
  const g = gen;
  try {
    const r = await fetch('/api/lehrer', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.assign({ pin, aktion: aktion || null }, extra)),
      cache: 'no-store',
    });
    const d = await r.json();
    netz(true);
    if (r.status === 401 || r.status === 429) { zeigePin(d); return null; }
    if (!r.ok) return null;
    if (g !== gen) return null;
    anwenden(d);
    return d;
  } catch (e) {
    netz(false);
    return null;
  }
}

let laeuft = false;
async function schleife() {
  clearTimeout(timer);
  if (laeuft) return;
  laeuft = true;
  if (!pinOffen) await anfrage();
  laeuft = false;
  timer = setTimeout(schleife, ABFRAGE_MS);
}

function netz(ok) {
  const n = $('#netz');
  n.textContent = ok ? '● verbunden' : '● keine Verbindung';
  n.classList.toggle('weg', !ok);
}

/* ---------- PIN ---------- */

function zeigePin(d) {
  pinOffen = true;
  $('#pinBox').hidden = false;
  const neu = d && d.eingerichtet === false;
  $('#pinText').textContent = neu
    ? 'Erste Benutzung: Lehrkraft-PIN festlegen (mindestens 4 Zeichen)'
    : 'Lehrkraft-PIN';
  const f = d && d.fehler;
  $('#pinFehler').textContent =
    f === 'gesperrt' ? 'Zu viele Versuche – bitte eine Minute warten.' :
    f === 'kurz' && pin ? 'Die PIN braucht mindestens 4 Zeichen.' :
    f === 'falsch' && pin ? 'Die PIN stimmt nicht.' : '';
  $('#pin').value = '';
  $('#pin').focus();
}

$('#pinForm').addEventListener('submit', async e => {
  e.preventDefault();
  pin = $('#pin').value.trim();
  pinOffen = false;
  const d = await anfrage();
  if (d) {
    schreiben(PIN_KEY, pin);
    $('#pinBox').hidden = true;
  }
});

/* ---------- Darstellung ---------- */

function anwenden(d) {
  const alt = stand;
  stand = d;
  modusZeigen(d.mitNamen);
  zusatzAktualisieren(d);
  if (d.status === 'offen') {
    zeigeHaupt(d);
    return;
  }
  if (animiert) return;
  const drama = !!alt && alt.status === 'offen' && !ruhig;
  if (d.sieger) {
    const s = d.runde + ':' + d.sieger;
    if (ansicht === 'sieg' && siegSchluessel === s) return;
    if (d.perLos && ansicht === 'gleich' && !ruhig) auslosen(d);
    else if (drama) trommel(d);
    else zeigeSieg(d);
  } else if (d.gleichstand) {
    const s = d.runde + ':' + d.gleichstand.join(',');
    if (ansicht === 'gleich' && gleichSchluessel === s) return;
    if (drama) trommel(d);
    else zeigeGleich(d);
  } else {
    zeigeLeer();
  }
}

function setzeAnsicht(a) {
  ansicht = a;
  $('#haupt').hidden = a !== 'haupt';
  $('#ergebnis').hidden = a === 'haupt';
  for (const id of ['trommel', 'sieg', 'gleich', 'leer']) $('#' + id).hidden = a !== id;
  if (a !== 'sieg') konfettiStopp();
}

function baueSpalten(optionen) {
  const s = optionen.join(',');
  if (s === spaltenSchluessel) return;
  spaltenSchluessel = s;
  vorher = {};
  const box = $('#spiele');
  box.textContent = '';
  box.style.setProperty('--spalten', optionen.length);
  for (const id of optionen) {
    const sp = spielZuId(id);
    const k = el('div', 'spiel');
    k.dataset.id = id;
    k.style.setProperty('--farbe', sp.farbe);
    const c = el('div', 'clip');
    c.append(clip(sp), el('div', 'krone', '👑'));
    const wert = el('div', 'wert');
    wert.append(el('b', 'zahl', '0'), el('span', 'pz', ''));
    const balken = el('div', 'balken');
    balken.append(el('i'));
    k.append(c, nameEl(sp.name), el('div', 'text', sp.text), wert, balken);
    box.append(k);
  }
}

function zeigeHaupt(d) {
  if (ansicht !== 'haupt') setzeAnsicht('haupt');
  animiert = false;
  baueSpalten(d.optionen);
  $('#stichHinweis').hidden = !d.stichwahl;
  $('#gesamt').textContent = d.gesamt;
  $('#gesamtText').textContent = d.gesamt === 1 ? 'Stimme' : 'Stimmen';
  $('#dabei').textContent = d.mitNamen && d.dabei ? `von ${d.dabei} dabei` : '';
  $('#btnBeenden').disabled = d.gesamt === 0;
  document.body.classList.toggle('verdeckt', verdeckt);
  $('#btnVerdeckt').firstChild.textContent = verdeckt ? 'Zwischenstand zeigen ' : 'Zwischenstand verbergen ';

  const max = Math.max(0, ...d.optionen.map(id => d.stimmen[id] || 0));
  const fuehrende = d.optionen.filter(id => max > 0 && (d.stimmen[id] || 0) === max);
  for (const k of document.querySelectorAll('.spiel')) {
    const id = k.dataset.id;
    const n = d.stimmen[id] || 0;
    const z = k.querySelector('.zahl');
    if (verdeckt) {
      z.textContent = '?';
      k.querySelector('.pz').textContent = '';
      k.style.setProperty('--anteil', '0%');
      k.classList.remove('vorn');
    } else {
      z.textContent = n;
      k.querySelector('.pz').textContent = d.gesamt ? prozent(n, d.gesamt) + ' %' : '';
      k.style.setProperty('--anteil', prozent(n, d.gesamt) + '%');
      k.classList.toggle('vorn', fuehrende.length === 1 && fuehrende[0] === id);
      if (vorher[id] != null && n > vorher[id]) {
        z.classList.remove('plus');
        void z.offsetWidth; // Animation neu starten
        z.classList.add('plus');
      }
    }
    vorher[id] = n;
  }
}

function karte(sp, cls) {
  const k = el('div', cls);
  k.style.setProperty('--farbe', sp.farbe);
  const c = el('div', 'clip');
  c.append(clip(sp));
  k.append(c, nameEl(sp.name));
  return k;
}

function stimmenText(n) {
  return `${n} ${n === 1 ? 'Stimme' : 'Stimmen'}`;
}

async function trommel(d) {
  animiert = true;
  setzeAnsicht('trommel');
  await warte(TROMMEL_MS);
  animiert = false;
  const s = stand;   // inzwischen evtl. geändert
  if (s.status !== 'beendet') { zeigeHaupt(s); return; }
  if (s.sieger) zeigeSieg(s);
  else if (s.gleichstand) zeigeGleich(s);
  else zeigeLeer();
}

function zeigeSieg(d) {
  const sp = spielZuId(d.sieger);
  siegSchluessel = d.runde + ':' + d.sieger;
  setzeAnsicht('sieg');
  const box = $('#siegKarte');
  box.textContent = '';
  const k = karte(sp, 'karte');
  k.append(el('div', 'pokal', '🏆'));
  box.append(k);
  box.style.setProperty('--farbe', sp.farbe);
  const n = d.stimmen[d.sieger] || 0;
  if (d.perLos) {
    $('#siegVorspann').textContent = 'DAS LOS HAT ENTSCHIEDEN!';
    $('#siegZahl').textContent = `Gleichstand mit je ${stimmenText(n)} – ausgelost aus ${d.gleichstand.map(id => spielZuId(id).name).join(', ')}`;
  } else {
    $('#siegVorspann').textContent = 'GEWONNEN!';
    $('#siegZahl').textContent = `${stimmenText(n)} von ${d.gesamt} (${prozent(n, d.gesamt)} %)`;
  }
  const rest = $('#rest');
  rest.textContent = '';
  d.optionen.filter(id => id !== d.sieger)
    .sort((a, b) => (d.stimmen[b] || 0) - (d.stimmen[a] || 0))
    .forEach(id => {
      const s = spielZuId(id);
      const li = el('li');
      li.style.setProperty('--farbe', s.farbe);
      li.append(el('b', '', s.name), el('span', '', stimmenText(d.stimmen[id] || 0)));
      rest.append(li);
    });
  const start = $('#btnStart');
  start.hidden = !sp.link;
  if (sp.link) {
    start.href = sp.link;
    start.textContent = `▶ ${sp.name} starten`;
  }
  konfetti();
}

function zeigeGleich(d) {
  gleichSchluessel = d.runde + ':' + d.gleichstand.join(',');
  setzeAnsicht('gleich');
  const n = d.stimmen[d.gleichstand[0]] || 0;
  $('#gleichText').textContent = `${d.gleichstand.length} Spiele mit je ${stimmenText(n)}`;
  const box = $('#gleichKarten');
  box.textContent = '';
  for (const id of d.gleichstand) {
    const k = karte(spielZuId(id), 'karte');
    k.dataset.id = id;
    box.append(k);
  }
}

function zeigeLeer() {
  setzeAnsicht('leer');
}

// Lichtlauf über die Spiele mit Gleichstand, langsamer werdend, endet beim ausgelosten Sieger
async function auslosen(d) {
  animiert = true;
  const karten = [...document.querySelectorAll('#gleichKarten .karte')];
  const ziel = Math.max(0, karten.findIndex(k => k.dataset.id === d.sieger));
  let i = 0;
  let pause = 70;
  let schritte = 0;
  while (pause < 420 || i !== ziel) {
    karten.forEach((k, j) => k.classList.toggle('an', j === i));
    await warte(pause);
    if (++schritte > 8) pause *= 1.13;
    i = (i + 1) % karten.length;
    if (schritte > 80) break;
  }
  karten.forEach((k, j) => k.classList.toggle('an', j === ziel));
  await warte(900);
  animiert = false;
  if (stand.status === 'beendet' && stand.sieger) zeigeSieg(stand);
  else anwenden(stand);
}

/* ---------- Gesamtwertung ---------- */

const MEDAILLEN = ['🥇', '🥈', '🥉'];
let zusatz = '';          // '' | 'wertung' | 'feier' – liegt über der Abstimmung
let neuesteNr = 0;        // zuletzt eingetragenes Ergebnis (wird hervorgehoben)
let feierGezeigt = false;
let feierLauf = 0;

function namenMap(d) {
  const m = {};
  for (const t of d.teilnehmer) m[t.id] = t.name;
  return m;
}
function medaillenText(m) {
  return m.map((n, i) => MEDAILLEN[i].repeat(Math.min(n, 4)) + (n > 4 ? '×' + n : '')).join('');
}
function punkteText(n) {
  return `${n} ${n === 1 ? 'Punkt' : 'Punkte'}`;
}

function modusZeigen(an) {
  document.body.classList.toggle('mitnamen', !!an);
  $('#modusText').textContent = an ? 'an' : 'aus';
  $('#btnModus').classList.toggle('an', !!an);
  $('#scan').textContent = an ? 'Scannen, Vornamen eingeben & abstimmen!' : 'Scannen & abstimmen!';
  if (!an && zusatz) setzeZusatz('');
}

function setzeZusatz(z) {
  if (z && stand && !stand.mitNamen) z = '';
  zusatz = z;
  $('#wertung').hidden = z !== 'wertung';
  $('#feier').hidden = z !== 'feier';
  if (z !== 'feier') konfettiStopp('#konfetti2');
  if (z === 'wertung' && stand) zeigeWertung(stand);
}

function zusatzAktualisieren(d) {
  // Seite während einer Siegerehrung neu geladen: Treppchen gleich zeigen
  if (d.feierUm && !zusatz && !feierGezeigt) { feierGezeigt = true; setzeZusatz('feier'); zeigeFeier(d, false); }
  // Siegerehrung woanders beendet
  if (!d.feierUm && zusatz === 'feier') setzeZusatz('wertung');
  if (zusatz === 'wertung') zeigeWertung(d);
  if ($('#dlgErgebnis').open) ergebnisNamen(d, false);
}

function zeigeWertung(d) {
  const n = d.verlauf.length;
  $('#wSub').textContent = `${n} ${n === 1 ? 'Spiel' : 'Spiele'} · 🥇 = 3 · 🥈 = 2 · 🥉 = 1 Punkt`;

  const ol = $('#wListe');
  const key = JSON.stringify(d.teilnehmer.map(t => [t.id, t.name, t.punkte, t.platz, t.aktiv]));
  if (ol.dataset.key !== key) {
    ol.dataset.key = key;
    ol.textContent = '';
    const anz = d.teilnehmer.length;
    const spalten = anz <= 10 ? 1 : anz <= 24 ? 2 : 3;
    ol.style.setProperty('--zeilen', Math.max(5, Math.ceil(anz / spalten)));
    ol.style.setProperty('--spalten', spalten);
    for (const t of d.teilnehmer) {
      const li = el('li', 'wz' + (t.punkte && t.platz <= 3 ? ' top' + t.platz : ''));
      li.dataset.id = t.id;
      li.tabIndex = 0;
      li.title = 'Anklicken: umbenennen oder entfernen';
      li.append(
        el('span', 'wplatz', t.punkte ? t.platz + '.' : '–'),
        el('span', 'wname', t.name),
        el('span', 'wmed', medaillenText(t.medaillen)),
        el('span', 'wpunkte', t.punkte ? String(t.punkte) : ''),
      );
      ol.append(li);
    }
  }
  $('#wLeer').hidden = d.teilnehmer.length > 0;

  const v = $('#wVerlauf');
  const vkey = JSON.stringify([d.verlauf, key, neuesteNr]);
  if (v.dataset.key !== vkey) {
    v.dataset.key = vkey;
    v.textContent = '';
    const namen = namenMap(d);
    for (const e of d.verlauf.slice().reverse()) {
      const sp = spielZuId(e.spiel);
      const li = el('li', e.nr === neuesteNr ? 'neu' : '');
      li.style.setProperty('--farbe', sp.farbe);
      const plaetze = el('span', 'vplaetze');
      e.plaetze.forEach((id, i) => {
        if (!id && i > 0) return;
        plaetze.append(el('span', 'vp', `${MEDAILLEN[i]} ${id ? namen[id] || '—' : '—'}`));
      });
      const x = el('button', 'x', '✕');
      x.type = 'button';
      x.title = 'Dieses Ergebnis löschen';
      x.dataset.nr = e.nr;
      li.append(el('span', 'vnr', e.nr + '.'), el('b', 'vspiel', sp.name), plaetze, x);
      v.append(li);
    }
  }
  $('#wVerlaufLeer').hidden = d.verlauf.length > 0;
  $('#btnFeier').disabled = !d.podest.length;
}

$('#wListe').addEventListener('click', e => {
  const li = e.target.closest('.wz');
  if (li) personDialog(li.dataset.id);
});
$('#wListe').addEventListener('keydown', e => {
  const li = e.target.closest('.wz');
  if (li && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); personDialog(li.dataset.id); }
});
$('#wVerlauf').addEventListener('click', e => {
  const x = e.target.closest('.x');
  if (!x) return;
  const nr = Number(x.dataset.nr);
  const eintrag = stand.verlauf.find(v => v.nr === nr);
  const sp = eintrag && spielZuId(eintrag.spiel);
  if (confirm(`Ergebnis ${nr} (${sp ? sp.name : ''}) löschen? Die Punkte daraus verfallen.`)) anfrage('ergebnis-loeschen', { nr });
});

/* ---------- Person umbenennen / entfernen ---------- */

let personId = null;
function personDialog(id) {
  const t = stand && stand.teilnehmer.find(x => x.id === id);
  if (!t) return;
  personId = id;
  $('#pName').value = t.name;
  $('#pInfo').textContent = (t.handy ? 'Mit dem Handy angemeldet' : 'Von der Lehrkraft eingetragen') +
    (t.punkte ? ` · ${punkteText(t.punkte)} ${medaillenText(t.medaillen)}` : ' · noch keine Punkte');
  $('#dlgPerson').showModal();
}
$('#dlgPerson').querySelector('form').addEventListener('submit', e => {
  const wert = e.submitter && e.submitter.value;
  const t = stand.teilnehmer.find(x => x.id === personId);
  if (wert === 'ok') {
    const name = $('#pName').value.trim();
    if (name && t && name !== t.name) anfrage('umbenennen', { id: personId, name });
  } else if (wert === 'entfernen') {
    if (!confirm(`${t ? t.name : 'Diese Person'} wirklich entfernen? Stimme und Medaillen werden gelöscht.`)) { e.preventDefault(); return; }
    anfrage('entfernen', { id: personId });
  }
});

/* ---------- Ergebnis eintragen ---------- */

let eSpiel = null;
let eWahl = [];   // IDs in der Reihenfolge 🥇 🥈 🥉

function ergebnisDialog() {
  if (!stand || !stand.mitNamen) return;
  // Vorschlag: das zuletzt gewählte Spiel
  eSpiel = stand.status === 'beendet' && stand.sieger ? stand.sieger : null;
  eWahl = [];
  const box = $('#eSpiele');
  box.textContent = '';
  for (const sp of SPIELE) {
    const b = el('button', 'espiel', sp.name);
    b.type = 'button';
    b.dataset.id = sp.id;
    b.style.setProperty('--farbe', sp.farbe);
    b.addEventListener('click', () => { eSpiel = sp.id; ergebnisZeichnen(); });
    box.append(b);
  }
  $('#eNeuName').value = '';
  $('#eFehler').textContent = '';
  ergebnisNamen(stand, true);
  $('#dlgErgebnis').showModal();
}

function ergebnisNamen(d, neu) {
  const box = $('#eNamen');
  const key = d.teilnehmer.map(t => t.id + ':' + t.name + ':' + (t.aktiv ? 1 : 0)).join('|');
  eWahl = eWahl.filter(id => d.teilnehmer.some(t => t.id === id));
  if (neu || box.dataset.key !== key) {
    box.dataset.key = key;
    box.textContent = '';
    const sortiert = d.teilnehmer.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
    if (!sortiert.length) box.append(el('p', 'leerhinweis', 'Noch niemand angemeldet. Namen ohne Handy unten hinzufügen.'));
    for (const t of sortiert) {
      const b = el('button', 'echip');
      b.type = 'button';
      b.dataset.id = t.id;
      b.title = t.aktiv ? 'Handy gerade verbunden' : '';
      b.append(el('span', 'punkt' + (t.aktiv ? ' an' : '')), el('span', 'ename', t.name), el('span', 'emed', ''));
      b.addEventListener('click', () => {
        const i = eWahl.indexOf(t.id);
        if (i >= 0) eWahl.splice(i, 1);
        else if (eWahl.length < 3) eWahl.push(t.id);
        ergebnisZeichnen();
      });
      box.append(b);
    }
  }
  ergebnisZeichnen();
}

function ergebnisZeichnen() {
  for (const b of document.querySelectorAll('.espiel')) b.classList.toggle('an', b.dataset.id === eSpiel);
  for (const b of document.querySelectorAll('.echip')) {
    const i = eWahl.indexOf(b.dataset.id);
    b.classList.toggle('an', i >= 0);
    b.querySelector('.emed').textContent = i >= 0 ? MEDAILLEN[i] : '';
  }
  const namen = namenMap(stand);
  const p = $('#ePlaetze');
  p.textContent = '';
  for (let i = 0; i < 3; i++) {
    const s = el('div', 'eplatz' + (eWahl[i] ? ' voll' : ''));
    s.append(el('span', 'emedaille', MEDAILLEN[i]), el('b', '', eWahl[i] ? namen[eWahl[i]] || '?' : '—'));
    p.append(s);
  }
  $('#eOk').disabled = !eSpiel || !eWahl.length;
}

async function neuerName() {
  const name = $('#eNeuName').value.trim();
  if (!name) return;
  const d = await anfrage('teilnehmer-neu', { name });
  if (d && d.neuId) {
    $('#eNeuName').value = '';
    $('#eFehler').textContent = '';
    if (eWahl.length < 3) eWahl.push(d.neuId);
    ergebnisNamen(d, true);
  } else {
    $('#eFehler').textContent = 'Der Name konnte nicht hinzugefügt werden (nur Buchstaben, höchstens 16).';
  }
}
$('#eNeuOk').addEventListener('click', neuerName);
$('#eNeuName').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); neuerName(); }
});

$('#dlgErgebnis').querySelector('form').addEventListener('submit', async e => {
  if (!e.submitter || e.submitter.value !== 'ok') return;
  e.preventDefault();   // erst schließen, wenn gespeichert
  if (!eSpiel || !eWahl.length) { $('#eFehler').textContent = 'Bitte das Spiel und mindestens Platz 1 wählen.'; return; }
  const letzte = d => (d && d.verlauf.length ? d.verlauf[d.verlauf.length - 1].nr : 0);
  const vorherNr = letzte(stand);
  const d = await anfrage('ergebnis', { spiel: eSpiel, plaetze: eWahl });
  if (!d || letzte(d) === vorherNr) { $('#eFehler').textContent = 'Das hat nicht geklappt – bitte noch einmal.'; return; }
  neuesteNr = letzte(d);
  $('#dlgErgebnis').close();
  setzeZusatz('wertung');
});

/* ---------- Siegerehrung ---------- */

async function zeigeFeier(d, animiert) {
  const lauf = ++feierLauf;
  const p = d.podest;
  $('#feierLeer').hidden = p.length > 0;
  $('#podest').hidden = !p.length;
  for (const st of document.querySelectorAll('.stufe')) {
    const s = p.find(x => x.platz === Number(st.dataset.platz));
    st.querySelector('.pnamen').textContent = s ? s.namen.join(' & ') : '';
    st.querySelector('.pwert').textContent = s ? `${punkteText(s.punkte)} · ${medaillenText(s.medaillen)}` : '';
    st.classList.toggle('leer', !s);
    st.classList.toggle('zu', animiert);
  }
  if (!animiert) { if (p.length) konfetti('#konfetti2'); return; }
  // von Platz 3 nach Platz 1 aufdecken (Platz 1 vor FEIER_MS, danach zeigen die Handys den eigenen Platz)
  let t0 = 0;
  for (const [platz, t] of [[3, 1200], [2, 3200], [1, 5500]]) {
    await warte(t - t0);
    t0 = t;
    if (lauf !== feierLauf) return;
    document.querySelector(`.stufe[data-platz="${platz}"]`).classList.remove('zu');
    if (platz === 1) konfetti('#konfetti2');
  }
}

function feierStarten() {
  if (!stand || !stand.podest.length) return;
  feierGezeigt = true;
  setzeZusatz('feier');
  zeigeFeier(stand, !ruhig);
  anfrage('feier');
}

/* ---------- Konfetti ---------- */

let konfettiLauf = 0;
function konfetti(sel = '#konfetti') {
  if (ruhig) return;
  const cv = $(sel);
  const ctx = cv.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  const farben = SPIELE.map(s => s.farbe).concat(['#ffffff', '#ffe066']);
  const teile = [];
  for (let i = 0; i < 220; i++) {
    teile.push({
      x: Math.random() * cv.width,
      y: -Math.random() * cv.height * 0.6,
      vx: (Math.random() - 0.5) * 3 * dpr,
      vy: (2 + Math.random() * 4) * dpr,
      w: (6 + Math.random() * 8) * dpr,
      h: (4 + Math.random() * 6) * dpr,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      f: farben[i % farben.length],
    });
  }
  const lauf = ++konfettiLauf;
  const start = performance.now();
  function bild(t) {
    if (lauf !== konfettiLauf) return;
    const alter = t - start;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.globalAlpha = alter > 4500 ? Math.max(0, 1 - (alter - 4500) / 1000) : 1;
    for (const p of teile) {
      p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vy += 0.03 * dpr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.f;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (alter < 5500) requestAnimationFrame(bild);
    else ctx.clearRect(0, 0, cv.width, cv.height);
  }
  requestAnimationFrame(bild);
}
function konfettiStopp(sel = '#konfetti') {
  konfettiLauf++;
  const cv = $(sel);
  cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
}

/* ---------- Neue Abstimmung ---------- */

function neuDialog() {
  const box = $('#neuAuswahl');
  box.textContent = '';
  const aktuell = stand ? stand.optionen : SPIELE.map(s => s.id);
  // Nach einer Stichwahl wieder alle anbieten
  const vor = stand && stand.stichwahl ? SPIELE.map(s => s.id) : aktuell;
  for (const sp of SPIELE) {
    const l = el('label', 'option');
    l.style.setProperty('--farbe', sp.farbe);
    const cb = el('input');
    cb.type = 'checkbox';
    cb.value = sp.id;
    cb.checked = vor.includes(sp.id);
    l.append(cb, el('span', '', sp.name));
    box.append(l);
  }
  $('#neuFehler').textContent = '';
  $('#dlgNeu').showModal();
}

$('#dlgNeu').querySelector('form').addEventListener('submit', e => {
  if (!e.submitter || e.submitter.value !== 'ok') return;
  const optionen = [...document.querySelectorAll('#neuAuswahl input:checked')].map(c => c.value);
  if (optionen.length < 2) {
    e.preventDefault();
    $('#neuFehler').textContent = 'Bitte mindestens 2 Spiele auswählen.';
    return;
  }
  anfrage('neu', { optionen });
  setzeZusatz('');
});

/* ---------- Knöpfe & Tasten ---------- */

function beenden() {
  if (stand && stand.status === 'offen' && stand.gesamt > 0) anfrage('beenden');
}
function umschaltenVerdeckt() {
  verdeckt = !verdeckt;
  schreiben(VERDECKT_KEY, verdeckt ? '1' : null);
  if (stand && stand.status === 'offen') zeigeHaupt(stand);
}
function vollbild() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
}

$('#btnBeenden').addEventListener('click', beenden);
$('#btnVerdeckt').addEventListener('click', umschaltenVerdeckt);
$('#btnNeu').addEventListener('click', neuDialog);
$('#btnNeu2').addEventListener('click', neuDialog);
$('#btnVoll').addEventListener('click', vollbild);
for (const b of ['#btnWeiter', '#btnWeiter2', '#btnWeiter3']) $(b).addEventListener('click', () => anfrage('fortsetzen'));
$('#btnStich').addEventListener('click', () => anfrage('stichwahl'));
for (const b of ['#btnErgebnis', '#btnErgebnis2', '#btnErgebnis3']) $(b).addEventListener('click', ergebnisDialog);
$('#btnWertung').addEventListener('click', () => setzeZusatz('wertung'));
$('#btnModus').addEventListener('click', () => {
  if (!stand) return;
  anfrage('modus', { mitNamen: !stand.mitNamen });
});
$('#btnWZurueck').addEventListener('click', () => setzeZusatz(''));
$('#btnNeu3').addEventListener('click', neuDialog);
$('#btnFeier').addEventListener('click', feierStarten);
$('#btnFeierW').addEventListener('click', () => { feierLauf++; setzeZusatz('wertung'); });
$('#btnFeierEnde').addEventListener('click', () => { feierLauf++; setzeZusatz('wertung'); anfrage('feier-ende'); });
$('#btnNeuerTag').addEventListener('click', () => {
  if (!confirm('Neuer Spieletag: Alle Namen, Ergebnisse und Stimmen werden gelöscht. Die Handys geben ihren Namen beim nächsten Mal neu ein.\n\nWirklich alles löschen?')) return;
  neuesteNr = 0;
  anfrage('neuer-tag');
});
$('#btnLos').addEventListener('click', () => anfrage('losen'));

// Nach Mausklick den Fokus vom Knopf nehmen, damit Enter nicht denselben Knopf noch einmal drückt
document.addEventListener('click', e => {
  const b = e.target.closest('button, a');
  if (b && e.detail > 0 && !b.closest('dialog, form')) b.blur();
});

// Nach dem Schließen eines Dialogs (auch mit Esc) bleibt sonst der Fokus darin hängen
for (const dlg of document.querySelectorAll('dialog')) {
  dlg.addEventListener('close', () => {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  });
}

document.addEventListener('keydown', e => {
  if (pinOffen || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('textarea, input:not([type="checkbox"])')) return;
  const k = e.key.toLowerCase();
  if (k === 'f') { vollbild(); return; }
  if (zusatz === 'feier') return;
  if (k === 'escape' && zusatz === 'wertung') setzeZusatz('');
  else if (k === 'w') setzeZusatz(zusatz === 'wertung' ? '' : 'wertung');
  else if (k === 'e') { e.preventDefault(); ergebnisDialog(); }
  else if (k === 'n') { e.preventDefault(); neuDialog(); }
  else if (zusatz) return;
  else if (k === 'enter' && ansicht === 'haupt') { e.preventDefault(); beenden(); }
  else if (k === 'v') umschaltenVerdeckt();
});

/* ---------- QR-Code & Start ---------- */

function qr() {
  const url = location.origin + '/';
  $('#url').textContent = location.host;
  const box = $('#qr');
  if (typeof QRCode === 'undefined') { box.textContent = url; return; }
  new QRCode(box, { text: url, width: 512, height: 512, correctLevel: QRCode.CorrectLevel.M });
}

// Bildschirm am Beamer-Laptop nicht abschalten lassen
let wachSperre = null;
async function wachHalten() {
  try { if ('wakeLock' in navigator && !document.hidden) wachSperre = await navigator.wakeLock.request('screen'); } catch (e) { /* egal */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wachHalten(); schleife(); } });

qr();
wachHalten();
schleife();
