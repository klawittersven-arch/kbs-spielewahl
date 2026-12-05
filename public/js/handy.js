/*
 * Handy-Seite: Einmal am Anfang den Vornamen eingeben, dann Spiel antippen = abstimmen.
 * Die Stimme lässt sich ändern, bis die Lehrkraft die Abstimmung beendet. Danach zeigt das
 * Handy das Ergebnis. Oben steht der eigene Stand in der Gesamtwertung; bei der Siegerehrung
 * zeigt das Handy den eigenen Platz.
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
let nameAendern = false;     // „Name ändern“ angetippt
let anmeldenSichtbar = false;
const NAME_KEY = 'kbs-spielewahl-name';
const MEDAILLEN = ['🥇', '🥈', '🥉'];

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
  if (stand && stand.feier && stand.feier.noch > 0) ms = Math.min(ms, stand.feier.noch + 150);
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
      if (d.fehler === 'name') meldung('Bitte zuerst Ihren Namen eingeben.', 'warn');
      else if (d.fehler === 'runde') meldung('Es gibt eine neue Abstimmung – bitte tippen Sie noch einmal.', 'warn');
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

function zeige(id) {
  for (const s of ['anmelden', 'feier', 'wahl', 'ende']) $('#' + s).hidden = s !== id;
}

function anwenden(d) {
  if (!d || typeof d !== 'object') return;
  const schluessel = JSON.stringify([d.runde, d.status, d.meine, d.ergebnis, d.spannungNoch > 0, d.ich, d.feier && d.feier.noch > 0]);
  if (schluessel !== standSchluessel) { standSchluessel = schluessel; letzteAenderung = Date.now(); }
  const neueRunde = !stand || stand.runde !== d.runde;
  stand = d;
  if (neueRunde || !sendet) gewaehlt = d.meine;
  if (!d.mitNamen) nameAendern = false;
  zeigeIch(d.ich);

  if (d.mitNamen && (!d.ich || nameAendern)) {
    zeigeAnmelden(d.ich);
  } else if (d.feier) {
    anmeldenSichtbar = false;
    zeige('feier');
    zeigeFeier(d);
  } else if (d.status === 'offen') {
    anmeldenSichtbar = false;
    zeige('wahl');
    $('#stichwahl').hidden = !d.stichwahl;
    baueKarten(d.optionen);
    zeichneAuswahl();
  } else {
    anmeldenSichtbar = false;
    zeige('ende');
    zeigeEnde(d);
  }
}

/* ---------- Name ---------- */

function zeigeAnmelden(ich) {
  zeige('anmelden');
  if (anmeldenSichtbar) return;   // nicht in die laufende Eingabe hineinschreiben
  anmeldenSichtbar = true;
  let gespeichert = '';
  try { gespeichert = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* egal */ }
  $('#name').value = ich ? ich.name.replace(/ \(\d+\)$/, '') : gespeichert;
  $('#btnNameZurueck').hidden = !ich;
  $('#btnMitmachen').textContent = ich ? 'Speichern' : 'Mitmachen';
  $('#nameMsg').textContent = '';
  if (!$('#name').value) $('#name').focus();
}

function zeigeIch(ich) {
  $('#ich').hidden = !ich || nameAendern;
  if (!ich) return;
  $('#ichName').textContent = ich.name;
  const m = ich.medaillen.map((n, i) => MEDAILLEN[i].repeat(Math.min(n, 5)) + (n > 5 ? '×' + n : '')).join('');
  $('#ichWertung').textContent = ich.punkte
    ? `${m} · ${ich.punkte} ${ich.punkte === 1 ? 'Punkt' : 'Punkte'} · Platz ${ich.platz}`
    : '';
}

// Den Namen gibt es schon: dieselbe Person (anderes Handy, anderer Browser) – oder jemand anderes?
function nameFrage(name) {
  const alt = $('#nameFrage'); if (alt) alt.remove();
  $('#nameMsg').textContent = '';
  const box = document.createElement('div');
  box.id = 'nameFrage'; box.className = 'namensfrage';
  const p = document.createElement('p');
  p.textContent = `„${name}“ ist schon dabei. Sind Sie das – zum Beispiel auf einem anderen Handy oder in einem anderen Browser?`;
  const ja = document.createElement('button'); ja.type = 'button'; ja.id = 'btnIchBins'; ja.textContent = 'Ja, das bin ich';
  const nein = document.createElement('button'); nein.type = 'button'; nein.id = 'btnAndere'; nein.className = 'zweit'; nein.textContent = 'Nein, ich bin jemand anderes';
  box.append(p, ja, nein);
  $('#btnMitmachen').before(box);
  ja.onclick = () => { box.remove(); nameSenden(true); };
  nein.onclick = () => {
    box.remove();
    $('#nameMsg').textContent = 'Dann schreiben Sie bitte noch den ersten Buchstaben Ihres Nachnamens dazu, z. B. „Mia K.“.';
    $('#name').focus();
  };
}

$('#nameForm').addEventListener('submit', e => { e.preventDefault(); nameSenden(false); });

async function nameSenden(bestaetigt) {
  const name = $('#name').value.trim();
  if (!name) { $('#nameMsg').textContent = 'Bitte geben Sie Ihren Vornamen ein.'; return; }
  const alt = $('#nameFrage'); if (alt) alt.remove();
  const knopf = $('#btnMitmachen');
  knopf.disabled = true;
  try {
    const r = await fetch('/api/name', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geraet, name, frage: true, bestaetigt }),
      cache: 'no-store',
    });
    const d = await r.json();
    netz(true);
    if (d.ok) {
      try { localStorage.setItem(NAME_KEY, name); } catch (err) { /* egal */ }
      nameAendern = false;
      anmeldenSichtbar = false;
      anwenden(d.stand);
    } else {
      if (d.fehler === 'name-gleich') nameFrage(d.name || name);
      else $('#nameMsg').textContent = d.fehler === 'voll'
        ? 'Es sind schon zu viele dabei.'
        : 'Bitte nur Buchstaben verwenden (höchstens 16).';
    }
  } catch (err) {
    netz(false);
    $('#nameMsg').textContent = 'Keine Verbindung – bitte noch einmal versuchen.';
  }
  knopf.disabled = false;
  planen();
}

$('#btnName').addEventListener('click', () => {
  nameAendern = true;
  anmeldenSichtbar = false;
  if (stand) anwenden(stand);
});
$('#btnNameZurueck').addEventListener('click', () => {
  nameAendern = false;
  anmeldenSichtbar = false;
  if (stand) anwenden(stand);
});

/* ---------- Siegerehrung ---------- */

function zeigeFeier(d) {
  const f = d.feier;
  const spannung = f.noch > 0;
  $('#feierSpannung').hidden = !spannung;
  $('#feierErgebnis').hidden = spannung;
  if (spannung) return;
  const ich = d.ich;
  $('#feierIch').textContent = !ich.punkte
    ? 'Glückwunsch an alle auf dem Treppchen! 👏'
    : ich.platz <= 3
      ? `${MEDAILLEN[ich.platz - 1]} Sie sind auf Platz ${ich.platz} – mit ${ich.punkte} ${ich.punkte === 1 ? 'Punkt' : 'Punkten'}!`
      : `Sie sind auf Platz ${ich.platz} von ${ich.von} – mit ${ich.punkte} ${ich.punkte === 1 ? 'Punkt' : 'Punkten'}.`;
  const ol = $('#feierPodest');
  ol.textContent = '';
  for (const s of f.podest) {
    const li = el('li');
    li.append(el('span', 'pmedaille', MEDAILLEN[s.platz - 1]), el('b', '', s.namen.join(', ')), el('span', 'ppunkte', `${s.punkte} P.`));
    ol.append(li);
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
  if (!sp) meldung('Tippen Sie auf Ihr Lieblingsspiel.');
  else if (sendet) meldung(`Ihre Stimme für ${sp.name} wird gesendet …`);
  else meldung(`✓ Ihre Stimme ist angekommen: ${sp.name}\nSie können noch wechseln, bis die Abstimmung endet.`, 'ok');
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
    if (d.meine === sieger.id) deine.textContent = '🎉 Ihre Wahl hat gewonnen!';
    else if (d.meine) deine.textContent = `Sie hatten ${spielZuId(d.meine).name} gewählt. Vielleicht beim nächsten Mal!`;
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
