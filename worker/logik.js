/*
 * Logik der Spielewahl ohne Cloudflare-Abhängigkeiten (lässt sich mit Node testen).
 *
 * Zustand – Abstimmung:
 *   runde        zählt hoch bei jeder neuen Abstimmung und jeder Stichwahl
 *   status       'offen' | 'beendet'
 *   optionen     Spiel-IDs, die zur Wahl stehen
 *   stichwahl    true, wenn diese Runde eine Stichwahl nach Gleichstand ist
 *   stimmen      { geraeteId: spielId } – eine Stimme pro Handy, änderbar solange offen
 *   sieger       Spiel-ID oder null
 *   gleichstand  Spiel-IDs bei Gleichstand (noch ohne Entscheidung) oder null
 *   perLos       true, wenn der Sieger ausgelost wurde
 *   entschiedenUm  Zeitpunkt, ab dem das Ergebnis feststeht (für die „Spannung“ auf den Handys)
 *
 * Einstellung:
 *   mitNamen     true = SuS geben einmal ihren Vornamen ein, es gibt eine Gesamtwertung über alle Spiele;
 *                false = nur abstimmen, ohne Namen (Standard). Bleibt auch an einem neuen Spieletag erhalten.
 *
 * Zustand – Spieletag (Gesamtwertung):
 *   teilnehmer   { id: { name, geraet } } – geraet = null, wenn die Lehrkraft den Namen eingetragen hat
 *   naechsteNr   für neue Teilnehmer-IDs (t1, t2, …)
 *   verlauf      [{ nr, spiel, plaetze: [id 🥇, id 🥈, id 🥉], um }] – eingetragene Spielergebnisse
 *   feierUm      Start der Siegerehrung (0 = keine)
 *   geaendert    Zeitpunkt der letzten Änderung
 */
import { SPIEL_IDS, SPANNUNG_MS, FEIER_MS } from '../public/js/spiele.js';

export const MAX_STIMMEN = 500;           // Schutz gegen Missbrauch
export const MAX_TEILNEHMER = 200;
export const MAX_VERLAUF = 200;
export const FRISCH_MS = 12 * 3600 * 1000; // nach 12 Stunden ohne Änderung: neuer Spieletag (alles gelöscht)
export const PUNKTE = [3, 2, 1];          // 🥇 🥈 🥉
export const NAME_MAX = 16;

const ID_MUSTER = /^[A-Za-z0-9_-]{8,64}$/;

export function geraetGueltig(id) {
  return typeof id === 'string' && ID_MUSTER.test(id);
}

// Nur bekannte Spiele, ohne Doppelte, in der Reihenfolge aus spiele.js; mindestens 2
export function optionenPruefen(liste) {
  if (!Array.isArray(liste)) return null;
  const gewaehlt = SPIEL_IDS.filter(id => liste.includes(id));
  return gewaehlt.length >= 2 ? gewaehlt : null;
}

function abstimmungsFelder(runde, optionen, jetzt) {
  return {
    runde,
    status: 'offen',
    optionen: optionen.slice(),
    stichwahl: false,
    stimmen: {},
    sieger: null,
    gleichstand: null,
    perLos: false,
    entschiedenUm: 0,
    geaendert: jetzt,
  };
}

export function neuerZustand(jetzt, runde = 1) {
  return {
    ...abstimmungsFelder(runde, SPIEL_IDS, jetzt),
    mitNamen: false,
    teilnehmer: {},
    naechsteNr: 1,
    verlauf: [],
    feierUm: 0,
  };
}

// Gespeicherten Zustand übernehmen und unbekannte/fehlende Felder reparieren
export function zustandErgaenzen(z, jetzt) {
  if (!z || typeof z !== 'object') return neuerZustand(jetzt);
  const n = neuerZustand(jetzt, Number(z.runde) > 0 ? Number(z.runde) : 1);
  n.optionen = optionenPruefen(z.optionen) || SPIEL_IDS.slice();
  n.status = z.status === 'beendet' ? 'beendet' : 'offen';
  n.stichwahl = !!z.stichwahl;
  n.mitNamen = !!z.mitNamen;
  if (z.stimmen && typeof z.stimmen === 'object') {
    for (const [g, s] of Object.entries(z.stimmen)) if (geraetGueltig(g) && n.optionen.includes(s)) n.stimmen[g] = s;
  }
  n.sieger = n.optionen.includes(z.sieger) ? z.sieger : null;
  n.gleichstand = Array.isArray(z.gleichstand) ? z.gleichstand.filter(id => n.optionen.includes(id)) : null;
  if (n.gleichstand && n.gleichstand.length < 2) n.gleichstand = null;
  n.perLos = !!z.perLos;
  n.entschiedenUm = Number(z.entschiedenUm) || 0;
  if (z.teilnehmer && typeof z.teilnehmer === 'object') {
    for (const [id, t] of Object.entries(z.teilnehmer)) {
      const name = t && nameSaeubern(t.name);
      if (/^t\d+$/.test(id) && name) n.teilnehmer[id] = { name, geraet: geraetGueltig(t.geraet) ? t.geraet : null };
    }
  }
  n.naechsteNr = Math.max(Number(z.naechsteNr) || 1, ...Object.keys(n.teilnehmer).map(id => Number(id.slice(1)) + 1));
  if (Array.isArray(z.verlauf)) {
    for (const e of z.verlauf) {
      if (!e || !SPIEL_IDS.includes(e.spiel) || !Array.isArray(e.plaetze)) continue;
      n.verlauf.push({
        nr: Number(e.nr) || n.verlauf.length + 1,
        spiel: e.spiel,
        plaetze: [0, 1, 2].map(i => (n.teilnehmer[e.plaetze[i]] ? e.plaetze[i] : null)),
        um: Number(e.um) || jetzt,
      });
    }
  }
  n.feierUm = Number(z.feierUm) || 0;
  n.geaendert = Number(z.geaendert) || jetzt;
  return n;
}

// Länger als FRISCH_MS unverändert → neuer Spieletag. true = ersetzt
export function auffrischen(z, jetzt) {
  if (jetzt - z.geaendert <= FRISCH_MS) return false;
  neuerTag(z, jetzt);
  return true;
}

// Alles löschen (Namen, Wertung, Stimmen). Die Runde zählt weiter, damit die Handys es merken
export function neuerTag(z, jetzt) {
  const mitNamen = z.mitNamen;
  Object.assign(z, neuerZustand(jetzt, z.runde + 1), { mitNamen });
  return true;
}

// Namen & Gesamtwertung ein-/ausschalten (Namen und Ergebnisse bleiben dabei gespeichert)
export function modusSetzen(z, mitNamen, jetzt) {
  mitNamen = !!mitNamen;
  if (z.mitNamen === mitNamen) return false;
  z.mitNamen = mitNamen;
  if (!mitNamen) z.feierUm = 0;
  z.geaendert = jetzt;
  return true;
}

/* ---------- Abstimmung ---------- */

export function zaehlen(z) {
  const n = {};
  for (const id of z.optionen) n[id] = 0;
  for (const s of Object.values(z.stimmen)) if (s in n) n[s]++;
  return n;
}

export function gesamt(z) {
  return Object.keys(z.stimmen).length;
}

// Stimme abgeben oder ändern (mit Gesamtwertung nur nach Eingabe des Namens)
export function abstimmen(z, geraet, wahl, runde, jetzt) {
  if (!geraetGueltig(geraet)) return 'geraet';
  if (z.mitNamen && !teilnehmerZuGeraet(z, geraet)) return 'name';
  if (Number(runde) !== z.runde) return 'runde';
  if (z.status !== 'offen') return 'beendet';
  if (!z.optionen.includes(wahl)) return 'wahl';
  if (!(geraet in z.stimmen) && gesamt(z) >= MAX_STIMMEN) return 'voll';
  if (z.stimmen[geraet] === wahl) return 'ok';
  z.stimmen[geraet] = wahl;
  z.geaendert = jetzt;
  return 'ok';
}

// Abstimmung beenden und Sieger bzw. Gleichstand bestimmen
export function beenden(z, jetzt) {
  if (z.status === 'beendet') return false;
  const n = zaehlen(z);
  const max = Math.max(0, ...Object.values(n));
  const vorn = max > 0 ? z.optionen.filter(id => n[id] === max) : [];
  z.status = 'beendet';
  z.sieger = vorn.length === 1 ? vorn[0] : null;
  z.gleichstand = vorn.length > 1 ? vorn : null;
  z.perLos = false;
  z.entschiedenUm = vorn.length === 1 ? jetzt : 0;
  z.geaendert = jetzt;
  return true;
}

// Beendete Abstimmung wieder öffnen (Stimmen bleiben erhalten)
export function fortsetzen(z, jetzt) {
  if (z.status === 'offen') return false;
  z.status = 'offen';
  z.sieger = null;
  z.gleichstand = null;
  z.perLos = false;
  z.entschiedenUm = 0;
  z.geaendert = jetzt;
  return true;
}

// Neue Abstimmung (alle Stimmen gelöscht, Namen und Wertung bleiben), optional nur mit ausgewählten Spielen
export function neueAbstimmung(z, optionen, jetzt) {
  const o = optionenPruefen(optionen) || SPIEL_IDS.slice();
  Object.assign(z, abstimmungsFelder(z.runde + 1, o, jetzt));
  z.feierUm = 0;
  return true;
}

// Stichwahl zwischen den Spielen mit Gleichstand
export function stichwahl(z, jetzt) {
  if (z.status !== 'beendet' || !z.gleichstand || z.sieger) return false;
  Object.assign(z, abstimmungsFelder(z.runde + 1, z.gleichstand, jetzt));
  z.stichwahl = true;
  return true;
}

// Bei Gleichstand den Sieger auslosen. zufall(n) liefert eine ganze Zahl 0 … n-1
export function losen(z, zufall, jetzt) {
  if (z.status !== 'beendet' || !z.gleichstand || z.sieger) return false;
  z.sieger = z.gleichstand[zufall(z.gleichstand.length)];
  z.perLos = true;
  z.entschiedenUm = jetzt;
  z.geaendert = jetzt;
  return true;
}

/* ---------- Namen ---------- */

// Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich, Apostroph; höchstens NAME_MAX Zeichen
export function nameSaeubern(roh) {
  let n = String(roh == null ? '' : roh).normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  n = [...n].slice(0, NAME_MAX).join('').trim();
  return n ? n : null;
}

// Gleiche Namen bekommen eine Nummer: „Mia“, „Mia (2)“
function eindeutig(z, name, ausser) {
  const vergeben = new Set(Object.entries(z.teilnehmer).filter(([id]) => id !== ausser).map(([, t]) => t.name.toLowerCase()));
  if (!vergeben.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const k = `${name} (${i})`;
    if (!vergeben.has(k.toLowerCase())) return k;
  }
}

export function teilnehmerZuGeraet(z, geraet) {
  if (!geraetGueltig(geraet)) return null;
  for (const [id, t] of Object.entries(z.teilnehmer)) if (t.geraet === geraet) return id;
  return null;
}

// Handy meldet sich mit Namen an (oder ändert ihn). Liefert die Teilnehmer-ID oder einen Fehler.
// opt.frage (neue Handy-Seite): Gibt es den Namen schon, kommt { fehler: 'name-gleich', name } zurück –
// das Handy fragt „Bist du das?“. opt.bestaetigt („Ja, das bin ich“): dieses Handy übernimmt den Eintrag.
export function anmelden(z, geraet, roh, jetzt, opt = {}) {
  if (!geraetGueltig(geraet)) return { fehler: 'geraet' };
  const name = nameSaeubern(roh);
  if (!name) return { fehler: 'name' };
  let id = teilnehmerZuGeraet(z, geraet);
  if (!id && opt.frage) {
    const klein = name.toLowerCase();
    const gleich = Object.keys(z.teilnehmer).find(x => z.teilnehmer[x].name.toLowerCase() === klein);
    if (gleich && !opt.bestaetigt) return { fehler: 'name-gleich', name: z.teilnehmer[gleich].name };
    if (gleich) {
      z.teilnehmer[gleich].geraet = geraet;
      z.geaendert = jetzt;
      return { id: gleich, uebernommen: true };
    }
  }
  if (id) {
    const t = z.teilnehmer[id];
    const basis = t.name.replace(/ \(\d+\)$/, '');
    if (name !== t.name && name !== basis) t.name = eindeutig(z, name, id);
  } else {
    if (Object.keys(z.teilnehmer).length >= MAX_TEILNEHMER) return { fehler: 'voll' };
    id = 't' + z.naechsteNr++;
    z.teilnehmer[id] = { name: eindeutig(z, name, null), geraet };
  }
  z.geaendert = jetzt;
  return { id };
}

// Lehrkraft trägt jemanden ohne Handy ein. Liefert die neue ID (oder null)
export function teilnehmerNeu(z, roh, jetzt) {
  const name = nameSaeubern(roh);
  if (!name || Object.keys(z.teilnehmer).length >= MAX_TEILNEHMER) return null;
  const id = 't' + z.naechsteNr++;
  z.teilnehmer[id] = { name: eindeutig(z, name, null), geraet: null };
  z.geaendert = jetzt;
  return id;
}

export function umbenennen(z, id, roh, jetzt) {
  const t = z.teilnehmer[id];
  const name = nameSaeubern(roh);
  if (!t || !name || name === t.name) return false;
  t.name = eindeutig(z, name, id);
  z.geaendert = jetzt;
  return true;
}

// Entfernt die Person samt Stimme; ihre Plätze im Verlauf bleiben leer
export function entfernen(z, id, jetzt) {
  const t = z.teilnehmer[id];
  if (!t) return false;
  if (t.geraet) delete z.stimmen[t.geraet];
  delete z.teilnehmer[id];
  for (const e of z.verlauf) e.plaetze = e.plaetze.map(p => (p === id ? null : p));
  z.geaendert = jetzt;
  return true;
}

/* ---------- Gesamtwertung ---------- */

// Spielergebnis eintragen: plaetze = [ID 🥇, ID 🥈, ID 🥉] (🥈/🥉 dürfen fehlen)
export function ergebnisEintragen(z, spiel, plaetze, jetzt) {
  if (!SPIEL_IDS.includes(spiel) || !Array.isArray(plaetze)) return false;
  const ids = plaetze.slice(0, 3).filter(id => typeof id === 'string' && z.teilnehmer[id]);
  if (!ids.length || new Set(ids).size !== ids.length) return false;
  while (ids.length < 3) ids.push(null);
  if (z.verlauf.length >= MAX_VERLAUF) z.verlauf.shift();
  const nr = z.verlauf.length ? z.verlauf[z.verlauf.length - 1].nr + 1 : 1;
  z.verlauf.push({ nr, spiel, plaetze: ids, um: jetzt });
  z.geaendert = jetzt;
  return true;
}

export function ergebnisLoeschen(z, nr, jetzt) {
  const i = z.verlauf.findIndex(e => e.nr === Number(nr));
  if (i < 0) return false;
  z.verlauf.splice(i, 1);
  z.geaendert = jetzt;
  return true;
}

// Rangliste aller Teilnehmenden: Punkte, dann mehr 🥇, dann mehr 🥈. Gleiche Werte = gleicher Platz
export function wertung(z) {
  const rec = {};
  for (const [id, t] of Object.entries(z.teilnehmer)) rec[id] = { id, name: t.name, punkte: 0, medaillen: [0, 0, 0] };
  for (const e of z.verlauf) {
    e.plaetze.forEach((id, i) => {
      if (id && rec[id]) { rec[id].punkte += PUNKTE[i]; rec[id].medaillen[i]++; }
    });
  }
  const liste = Object.values(rec).sort((a, b) =>
    b.punkte - a.punkte || b.medaillen[0] - a.medaillen[0] || b.medaillen[1] - a.medaillen[1] || a.name.localeCompare(b.name, 'de'));
  let platz = 0;
  let vorher = null;
  liste.forEach((r, i) => {
    const s = r.punkte + ':' + r.medaillen.join(',');
    if (s !== vorher) { platz = i + 1; vorher = s; }
    r.platz = platz;
  });
  return liste;
}

// Die ersten drei Plätze (nur mit Punkten); bei Gleichstand mehrere Namen auf einer Stufe
export function podest(liste) {
  const p = [];
  for (const r of liste) {
    if (r.punkte <= 0 || r.platz > 3) break;
    let s = p.find(x => x.platz === r.platz);
    if (!s) p.push(s = { platz: r.platz, punkte: r.punkte, medaillen: r.medaillen, namen: [] });
    s.namen.push(r.name);
  }
  return p;
}

/* ---------- Ansichten ---------- */

function ergebnis(z) {
  return { stimmen: zaehlen(z), sieger: z.sieger, gleichstand: z.gleichstand, perLos: z.perLos };
}

// Was ein Handy sehen darf: Zwischenstände erst nach dem Beenden, von der Wertung nur den eigenen Stand
export function handyAnsicht(z, geraet, jetzt) {
  const id = z.mitNamen ? teilnehmerZuGeraet(z, geraet) : null;
  const a = {
    runde: z.runde,
    status: z.status,
    optionen: z.optionen,
    stichwahl: z.stichwahl,
    mitNamen: z.mitNamen,
    meine: (geraetGueltig(geraet) && z.stimmen[geraet]) || null,
    ich: null,
  };
  if (id) {
    const w = wertung(z);
    const r = w.find(x => x.id === id);
    a.ich = { name: r.name, punkte: r.punkte, medaillen: r.medaillen, platz: r.punkte ? r.platz : null, von: w.length };
    if (z.feierUm) a.feier = { noch: Math.max(0, z.feierUm + FEIER_MS - jetzt), podest: podest(w) };
  }
  if (z.status === 'beendet') {
    a.ergebnis = ergebnis(z);
    a.gesamt = gesamt(z);
    a.spannungNoch = z.entschiedenUm ? Math.max(0, z.entschiedenUm + SPANNUNG_MS - jetzt) : 0;
  }
  return a;
}

// Die Lehrkraft (Beamer) sieht alles. aktiv = Geräte, die sich gerade gemeldet haben
export function lehrerAnsicht(z, aktiv = new Set()) {
  const w = wertung(z);
  return {
    runde: z.runde,
    status: z.status,
    optionen: z.optionen,
    stichwahl: z.stichwahl,
    mitNamen: z.mitNamen,
    gesamt: gesamt(z),
    ...ergebnis(z),
    teilnehmer: w.map(r => {
      const t = z.teilnehmer[r.id];
      return { ...r, handy: !!t.geraet, aktiv: !!t.geraet && aktiv.has(t.geraet), abgestimmt: !!t.geraet && t.geraet in z.stimmen };
    }),
    dabei: Object.values(z.teilnehmer).filter(t => t.geraet).length,
    verlauf: z.verlauf,
    podest: podest(w),
    feierUm: z.feierUm,
  };
}

// Lehrkraft-Aktion ausführen. Liefert etwas „Wahres“, wenn sich etwas geändert hat
// (bei 'teilnehmer-neu' die neue ID)
export function lehrerAktion(z, aktion, d, zufall, jetzt) {
  d = d || {};
  switch (aktion) {
    case 'beenden': return beenden(z, jetzt);
    case 'fortsetzen': return fortsetzen(z, jetzt);
    case 'neu': return neueAbstimmung(z, d.optionen, jetzt);
    case 'stichwahl': return stichwahl(z, jetzt);
    case 'losen': return losen(z, zufall, jetzt);
    case 'ergebnis': return ergebnisEintragen(z, d.spiel, d.plaetze, jetzt);
    case 'ergebnis-loeschen': return ergebnisLoeschen(z, d.nr, jetzt);
    case 'teilnehmer-neu': return teilnehmerNeu(z, d.name, jetzt);
    case 'umbenennen': return umbenennen(z, d.id, d.name, jetzt);
    case 'entfernen': return entfernen(z, d.id, jetzt);
    case 'feier': z.feierUm = jetzt; z.geaendert = jetzt; return true;
    case 'feier-ende': if (!z.feierUm) return false; z.feierUm = 0; z.geaendert = jetzt; return true;
    case 'neuer-tag': return neuerTag(z, jetzt);
    case 'modus': return modusSetzen(z, d.mitNamen, jetzt);
    default: return false;
  }
}

// PIN-Hash (SHA-256 mit festem Zusatz)
export async function hashen(text) {
  const daten = new TextEncoder().encode('kbs-spielewahl:' + text);
  const h = await crypto.subtle.digest('SHA-256', daten);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
