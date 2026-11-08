/*
 * Handy-Seite: Spiel antippen = abstimmen. Die Stimme lässt sich ändern, bis die Lehrkraft
 * die Abstimmung beendet. Danach zeigt das Handy das Ergebnis.
 * Der Stand wird regelmäßig abgefragt (nur solange die Seite sichtbar ist).
 */
import { SPIELE, spielZuId } from './spiele.js';
import { clip, el, nameEl, prozent } from './clip.js';

const $ = s => document.querySelector(s);
const ABFRAGE_OFFEN = 2500;        // ms zwischen zwei Abfragen während der Abstimmung
const ABFRAGE_SONST = 5000;        // ms nach dem Beenden
const EINSCHLAFEN = 20 * 60000;    // nach 20 Minuten ohne Änderung keine Abfragen mehr
const ID_MUSTER = /^[A-Za-z0-9_-]{8,64}$/;

const geraet = geraetId();
let stand = null;            // letzte Antwort des Servers
let gewaehlt = null;         // angetippt (wird ggf. noch gesendet)
let sendNr = 0;
let sendet = false;
let timer = null;
let kartenSchluessel = '';
let standSchluessel = '';
let letzteAenderung = Date.now();
let eingeschlafen = false;
let fehlerSeit = 0;

function zufallsId() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Zufällige Kennung dieses Handys (keine persönlichen Daten), damit jede*r nur eine Stimme hat
function geraetId() {
  const KEY = 'kbs-spielewahl-geraet';
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !ID_MUSTER.test(id)) { id = zufallsId(); localStorage.setItem(KEY, id); }
    return id;
  } catch (e) {
    return zufallsId();
  }
}

/* ---------- Verbindung ---------- */

async function laden() {
  clearTimeout(timer);
  try {
    const r = await fetch('/api/stand?geraet=' + encodeURIComponent(geraet), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    netz(true);
    anwenden(await r.json());
  } catch (e) {
    netz(false);
  }
  planen();
}

function planen() {
  clearTimeout(timer);
  if (document.hidden || eingeschlafen) return;
  if (Date.now() - letzteAenderung > EINSCHLAFEN) {
    eingeschlafen = true;
    $('#schlaf').hidden = false;
    return;
  }
  let ms = stand && stand.status === 'offen' ? ABFRAGE_OFFEN : ABFRAGE_SONST;
  if (stand && stand.spannungNoch > 0) ms = Math.min(ms, stand.spannungNoch + 150);
  timer = setTimeout(laden, ms);
}

function netz(ok) {
  $('#laden').hidden = true;
  if (ok) { fehlerSeit = 0; $('#netz').hidden = true; return; }
  if (!fehlerSeit) fehlerSeit = Date.now();
  // kurze Aussetzer nicht gleich melden
  $('#netz').hidden = Date.now() - fehlerSeit < 4000 && !!stand;
}

async function abstimmen(id) {
  if (!stand || stand.status !== 'offen') return;
  if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) { /* egal */ } }
  gewaehlt = id;
  sendet = true;
  zeichneAuswahl();
  const nr = ++sendNr;
  try {
    const r = await fetch('/api/stimme', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geraet, runde: stand.runde, wahl: id }),
      cache: 'no-store',
    });
    const d = await r.json();
    if (nr !== sendNr) return;
    sendet = false;
    netz(true);
    if (d.stand) anwenden(d.stand);
    if (!d.ok) {
      gewaehlt = stand ? stand.meine : null;
      zeichneAuswahl();
      if (d.fehler === 'runde') meldung('Es gibt eine neue Abstimmung – bitte tippe noch einmal.', 'warn');
      else if (d.fehler === 'beendet') meldung('Die Abstimmung ist schon beendet.', 'warn');
      else if (d.fehler === 'voll') meldung('Es haben schon zu viele abgestimmt.', 'warn');
      else meldung('Das hat nicht geklappt – bitte noch einmal tippen.', 'warn');
    }
  } catch (e) {
    if (nr !== sendNr) return;
    sendet = false;
    netz(false);
    gewaehlt = stand ? stand.meine : null;
    zeichneAuswahl();
    meldung('Nicht gesendet – keine Verbindung. Bitte noch einmal tippen.', 'warn');
  }
  planen();
}

/* ---------- Darstellung ---------- */

function anwenden(d) {
  if (!d || typeof d !== 'object') return;
  const schluessel = JSON.stringify([d.runde, d.status, d.meine, d.ergebnis, d.spannungNoch > 0]);
  if (schluessel !== standSchluessel) { standSchluessel = schluessel; letzteAenderung = Date.now(); }
  const neueRunde = !stand || stand.runde !== d.runde;
  stand = d;
  if (neueRunde || !sendet) gewaehlt = d.meine;

  if (d.status === 'offen') {
    $('#ende').hidden = true;
    $('#wahl').hidden = false;
    $('#stichwahl').hidden = !d.stichwahl;
    baueKarten(d.optionen);
    zeichneAuswahl();
  } else {
    $('#wahl').hidden = true;
    $('#ende').hidden = false;
    zeigeEnde(d);
  }
}

function baueKarten(optionen) {
  const s = optionen.join(',');
  if (s === kartenSchluessel) return;
  kartenSchluessel = s;
  const box = $('#karten');
  box.textContent = '';
  box.dataset.anzahl = optionen.length;
  for (const id of optionen) {
    const sp = spielZuId(id);
    if (!sp) continue;
    const b = el('button', 'karte');
    b.type = 'button';
    b.dataset.id = id;
    b.style.setProperty('--farbe', sp.farbe);
    b.setAttribute('aria-pressed', 'false');
    const c = el('span', 'clip');
    c.append(clip(sp), el('span', 'haken', '✓'));
    b.append(c, nameEl(sp.name), el('span', 'text', sp.text));
    b.addEventListener('click', () => abstimmen(id));
    box.append(b);
  }
}

function zeichneAuswahl() {
  for (const b of document.querySelectorAll('.karte')) {
    const an = b.dataset.id === gewaehlt;
    b.classList.toggle('an', an);
    b.classList.toggle('aus', !!gewaehlt && !an);
    b.setAttribute('aria-pressed', an ? 'true' : 'false');
  }
  const sp = spielZuId(gewaehlt);
  if (!sp) meldung('Tippe auf dein Lieblingsspiel.');
  else if (sendet) meldung(`Sende deine Stimme für ${sp.name} …`);
  else meldung(`✓ Deine Stimme ist angekommen: ${sp.name}\nDu kannst noch wechseln, bis die Abstimmung endet.`, 'ok');
}

function meldung(text, art) {
  const s = $('#status');
  s.textContent = text;
  s.className = 'status' + (art ? ' ' + art : '');
}

function zeigeEnde(d) {
  const spannung = d.spannungNoch > 0;
  $('#spannung').hidden = !spannung;
  $('#ausgang').hidden = spannung;
  if (spannung) return;

  const e = d.ergebnis || {};
  const stimmen = e.stimmen || {};
  const sieger = spielZuId(e.sieger);
  const box = $('#sieger');
  box.textContent = '';
  const deine = $('#deine');
  deine.textContent = '';

  if (sieger) {
    $('#vorspann').textContent = e.perLos ? 'Gleichstand – das Los hat entschieden:' : 'Gewonnen hat';
    const k = el('div', 'siegerkarte');
    k.style.setProperty('--farbe', sieger.farbe);
    const c = el('span', 'clip');
    c.append(clip(sieger));
    k.append(c, nameEl(sieger.name), el('div', 'pokal', '🏆'));
    box.append(k);
    if (d.meine === sieger.id) deine.textContent = '🎉 Deine Wahl hat gewonnen!';
    else if (d.meine) deine.textContent = `Du hattest ${spielZuId(d.meine).name} gewählt. Vielleicht beim nächsten Mal!`;
  } else if (e.gleichstand) {
    $('#vorspann').textContent = 'Gleichstand!';
    const namen = e.gleichstand.map(id => spielZuId(id).name);
    box.append(el('p', 'gleich', namen.join(' · ')));
    deine.textContent = 'Die Lehrkraft entscheidet gleich: Stichwahl oder Los.';
  } else {
    $('#vorspann').textContent = 'Abstimmung beendet';
    box.append(el('p', 'gleich', 'Es wurden keine Stimmen abgegeben.'));
  }

  const liste = $('#liste');
  liste.textContent = '';
  const gesamt = d.gesamt || 0;
  const sortiert = d.optionen.slice().sort((a, b) => (stimmen[b] || 0) - (stimmen[a] || 0));
  for (const id of sortiert) {
    const sp = spielZuId(id);
    const n = stimmen[id] || 0;
    const li = el('li', id === e.sieger ? 'top' : '');
    li.style.setProperty('--farbe', sp.farbe);
    li.style.setProperty('--anteil', prozent(n, gesamt) + '%');
    li.append(el('span', 'lname', sp.name), el('span', 'lzahl', `${n} ${n === 1 ? 'Stimme' : 'Stimmen'}`), el('span', 'lbalken'));
    liste.append(li);
  }
}

/* ---------- Start ---------- */

function aufwachen() {
  eingeschlafen = false;
  letzteAenderung = Date.now();
  $('#schlaf').hidden = true;
  laden();
}

// Zurück zur Seite (z. B. Handy entsperrt): sofort aktualisieren
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) aufwachen();
  else clearTimeout(timer);
});
$('#btnWach').addEventListener('click', aufwachen);

laden();
