/*
 * Abstimmungs-Logik ohne Cloudflare-Abhängigkeiten (lässt sich mit Node testen).
 *
 * Zustand:
 *   runde        zählt hoch bei jeder neuen Abstimmung und jeder Stichwahl
 *   status       'offen' | 'beendet'
 *   optionen     Spiel-IDs, die zur Wahl stehen
 *   stichwahl    true, wenn diese Runde eine Stichwahl nach Gleichstand ist
 *   stimmen      { geraeteId: spielId } – eine Stimme pro Handy, änderbar solange offen
 *   sieger       Spiel-ID oder null
 *   gleichstand  Spiel-IDs bei Gleichstand (noch ohne Entscheidung) oder null
 *   perLos       true, wenn der Sieger ausgelost wurde
 *   entschiedenUm  Zeitpunkt, ab dem das Ergebnis feststeht (für die „Spannung“ auf den Handys)
 *   geaendert    Zeitpunkt der letzten Änderung
 */
import { SPIEL_IDS, SPANNUNG_MS } from '../public/js/spiele.js';

export const MAX_STIMMEN = 500;          // Schutz gegen Missbrauch
export const FRISCH_MS = 6 * 3600 * 1000; // nach 6 Stunden ohne Änderung beginnt automatisch eine neue Abstimmung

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

export function neuerZustand(jetzt, runde = 1, optionen = SPIEL_IDS.slice()) {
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

// Gespeicherten Zustand übernehmen und unbekannte/fehlende Felder reparieren
export function zustandErgaenzen(z, jetzt) {
  if (!z || typeof z !== 'object') return neuerZustand(jetzt);
  const n = neuerZustand(jetzt, Number(z.runde) > 0 ? Number(z.runde) : 1, optionenPruefen(z.optionen) || SPIEL_IDS);
  n.status = z.status === 'beendet' ? 'beendet' : 'offen';
  n.stichwahl = !!z.stichwahl;
  if (z.stimmen && typeof z.stimmen === 'object') {
    for (const [g, s] of Object.entries(z.stimmen)) if (geraetGueltig(g) && n.optionen.includes(s)) n.stimmen[g] = s;
  }
  n.sieger = n.optionen.includes(z.sieger) ? z.sieger : null;
  n.gleichstand = Array.isArray(z.gleichstand) ? z.gleichstand.filter(id => n.optionen.includes(id)) : null;
  if (n.gleichstand && n.gleichstand.length < 2) n.gleichstand = null;
  n.perLos = !!z.perLos;
  n.entschiedenUm = Number(z.entschiedenUm) || 0;
  n.geaendert = Number(z.geaendert) || jetzt;
  return n;
}

// Alte Abstimmung (länger als FRISCH_MS unverändert) durch eine neue ersetzen. true = ersetzt
export function auffrischen(z, jetzt) {
  if (jetzt - z.geaendert <= FRISCH_MS) return false;
  Object.assign(z, neuerZustand(jetzt, z.runde + 1));
  return true;
}

export function zaehlen(z) {
  const n = {};
  for (const id of z.optionen) n[id] = 0;
  for (const s of Object.values(z.stimmen)) if (s in n) n[s]++;
  return n;
}

export function gesamt(z) {
  return Object.keys(z.stimmen).length;
}

// Stimme abgeben oder ändern
export function abstimmen(z, geraet, wahl, runde, jetzt) {
  if (!geraetGueltig(geraet)) return 'geraet';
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

// Neue Abstimmung (alle Stimmen gelöscht), optional nur mit ausgewählten Spielen
export function neueAbstimmung(z, optionen, jetzt) {
  const o = optionenPruefen(optionen) || SPIEL_IDS.slice();
  Object.assign(z, neuerZustand(jetzt, z.runde + 1, o));
  return true;
}

// Stichwahl zwischen den Spielen mit Gleichstand
export function stichwahl(z, jetzt) {
  if (z.status !== 'beendet' || !z.gleichstand || z.sieger) return false;
  Object.assign(z, neuerZustand(jetzt, z.runde + 1, z.gleichstand));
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

function ergebnis(z) {
  return { stimmen: zaehlen(z), sieger: z.sieger, gleichstand: z.gleichstand, perLos: z.perLos };
}

// Was ein Handy sehen darf: Zwischenstände erst nach dem Beenden
export function handyAnsicht(z, geraet, jetzt) {
  const a = {
    runde: z.runde,
    status: z.status,
    optionen: z.optionen,
    stichwahl: z.stichwahl,
    meine: (geraetGueltig(geraet) && z.stimmen[geraet]) || null,
  };
  if (z.status === 'beendet') {
    a.ergebnis = ergebnis(z);
    a.gesamt = gesamt(z);
    a.spannungNoch = z.entschiedenUm ? Math.max(0, z.entschiedenUm + SPANNUNG_MS - jetzt) : 0;
  }
  return a;
}

// Die Lehrkraft (Beamer) sieht immer alles
export function lehrerAnsicht(z) {
  return {
    runde: z.runde,
    status: z.status,
    optionen: z.optionen,
    stichwahl: z.stichwahl,
    gesamt: gesamt(z),
    ...ergebnis(z),
  };
}

// Lehrkraft-Aktion ausführen. Liefert true, wenn sich etwas geändert hat
export function lehrerAktion(z, aktion, daten, zufall, jetzt) {
  switch (aktion) {
    case 'beenden': return beenden(z, jetzt);
    case 'fortsetzen': return fortsetzen(z, jetzt);
    case 'neu': return neueAbstimmung(z, daten && daten.optionen, jetzt);
    case 'stichwahl': return stichwahl(z, jetzt);
    case 'losen': return losen(z, zufall, jetzt);
    default: return false;
  }
}

// PIN-Hash (SHA-256 mit festem Zusatz)
export async function hashen(text) {
  const daten = new TextEncoder().encode('kbs-spielewahl:' + text);
  const h = await crypto.subtle.digest('SHA-256', daten);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
