/*
 * Beamer-Seite der Lehrkraft: QR-Code, Live-Balken, Ergebnis mit Siegerauftritt,
 * Gleichstand (Stichwahl oder Los), neue Abstimmung. Alles Wichtige liegt beim Server;
 * die Seite fragt den Stand jede Sekunde ab (mit der Lehrkraft-PIN).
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

/* ---------- Konfetti ---------- */

let konfettiLauf = 0;
function konfetti() {
  if (ruhig) return;
  const cv = $('#konfetti');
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
function konfettiStopp() {
  konfettiLauf++;
  const cv = $('#konfetti');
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
$('#btnLos').addEventListener('click', () => anfrage('losen'));

// Nach Mausklick den Fokus vom Knopf nehmen, damit Enter nicht denselben Knopf noch einmal drückt
document.addEventListener('click', e => {
  const b = e.target.closest('button, a');
  if (b && e.detail > 0 && !b.closest('dialog, form')) b.blur();
});

// Nach dem Schließen des Dialogs (auch mit Esc) bleibt sonst der Fokus auf einem Häkchen hängen
$('#dlgNeu').addEventListener('close', () => {
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
});

document.addEventListener('keydown', e => {
  if (pinOffen || $('#dlgNeu').open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('textarea, input:not([type="checkbox"])')) return;
  const k = e.key.toLowerCase();
  if (k === 'enter' && ansicht === 'haupt') { e.preventDefault(); beenden(); }
  else if (k === 'v') umschaltenVerdeckt();
  else if (k === 'n') { e.preventDefault(); neuDialog(); }
  else if (k === 'f') vollbild();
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
