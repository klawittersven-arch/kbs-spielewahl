// Unit-Tests der Logik:  cd tests && node --test logik.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../worker/logik.js';

const G = ['geraet-aaaa1', 'geraet-bbbb2', 'geraet-cccc3', 'geraet-dddd4'];

// Zustand mit angemeldeten Handys
function mitNamen(namen = ['Mia', 'Ben', 'Ali', 'Lea']) {
  const z = L.neuerZustand(0);
  L.modusSetzen(z, true, 0);
  const ids = namen.map((n, i) => L.anmelden(z, G[i], n, 0).id);
  return { z, ids };
}

test('Standard: abstimmen ohne Namen; Handy sieht keine Namensabfrage', () => {
  const z = L.neuerZustand(0);
  assert.equal(z.mitNamen, false);
  assert.equal(L.abstimmen(z, G[0], 'kart', 1, 1), 'ok');
  const a = L.handyAnsicht(z, G[0], 2);
  assert.equal(a.mitNamen, false);
  assert.equal(a.ich, null);
  assert.equal(a.meine, 'kart');
  // einschalten: wer noch keinen Namen hat, muss ihn jetzt eingeben; abgegebene Stimmen bleiben
  assert.ok(L.lehrerAktion(z, 'modus', { mitNamen: true }, null, 3));
  assert.equal(L.abstimmen(z, G[1], 'kart', 1, 4), 'name');
  assert.equal(L.gesamt(z), 1);
  // bleibt an einem neuen Spieletag erhalten
  L.neuerTag(z, 5);
  assert.equal(z.mitNamen, true);
  L.lehrerAktion(z, 'feier', {}, null, 6);
  L.lehrerAktion(z, 'modus', { mitNamen: false }, null, 7);
  assert.equal(z.feierUm, 0, 'ausschalten beendet die Siegerehrung');
});

test('Mit Namen: ohne Namen keine Stimme; Stimme abgeben, ändern, Runde und Wahl werden geprüft', () => {
  const z = L.neuerZustand(1000);
  L.modusSetzen(z, true, 1000);
  assert.equal(L.abstimmen(z, G[0], 'kart', 1, 1001), 'name');
  L.anmelden(z, G[0], 'Mia', 1001);
  L.anmelden(z, G[1], 'Ben', 1001);
  assert.equal(L.abstimmen(z, G[0], 'kart', 1, 1001), 'ok');
  assert.equal(L.abstimmen(z, G[0], 'tetris', 1, 1002), 'ok');
  assert.deepEqual(L.zaehlen(z), { jumpnrun: 0, kart: 0, tetris: 1, cannonhill: 0 });
  assert.equal(L.abstimmen(z, G[1], 'kart', 2, 1003), 'runde');
  assert.equal(L.abstimmen(z, G[1], 'schach', 1, 1003), 'wahl');
  assert.equal(L.abstimmen(z, 'kurz', 'kart', 1, 1003), 'geraet');
  assert.equal(L.gesamt(z), 1);
});

test('Handys sehen Zwischenstände erst nach dem Beenden, Lehrkraft immer', () => {
  const { z } = mitNamen();
  L.abstimmen(z, G[0], 'kart', 1, 1);
  assert.equal(L.handyAnsicht(z, G[0], 2).ergebnis, undefined);
  assert.equal(L.handyAnsicht(z, G[0], 2).meine, 'kart');
  assert.equal(L.lehrerAnsicht(z).stimmen.kart, 1);
  L.beenden(z, 10);
  const a = L.handyAnsicht(z, G[1], 11);
  assert.equal(a.ergebnis.sieger, 'kart');
  assert.equal(a.meine, null);
  assert.ok(a.spannungNoch > 0);
  assert.equal(L.handyAnsicht(z, G[1], 10 + 60000).spannungNoch, 0);
  assert.equal(L.abstimmen(z, G[1], 'tetris', 1, 12), 'beendet');
});

test('Gleichstand: Stichwahl oder Los', () => {
  const { z } = mitNamen();
  L.abstimmen(z, G[0], 'kart', 1, 1);
  L.abstimmen(z, G[1], 'tetris', 1, 1);
  L.abstimmen(z, G[2], 'jumpnrun', 1, 1);
  L.abstimmen(z, G[3], 'kart', 1, 1);
  L.abstimmen(z, G[2], 'tetris', 1, 1);  // umentschieden → 2:2
  L.beenden(z, 5);
  assert.equal(z.sieger, null);
  assert.deepEqual(z.gleichstand, ['kart', 'tetris']);
  const kopie = structuredClone(z);
  assert.ok(L.losen(kopie, () => 1, 6));
  assert.equal(kopie.sieger, 'tetris');
  assert.ok(kopie.perLos);
  assert.ok(L.stichwahl(z, 7));
  assert.equal(z.runde, 2);
  assert.ok(z.stichwahl);
  assert.deepEqual(z.optionen, ['kart', 'tetris']);
  assert.equal(L.gesamt(z), 0);
  assert.equal(L.abstimmen(z, G[0], 'jumpnrun', 2, 8), 'wahl');
  assert.equal(Object.keys(z.teilnehmer).length, 4, 'Namen bleiben bei der Stichwahl');
});

test('Fortsetzen, neue Abstimmung mit Auswahl, keine Stimmen', () => {
  const { z } = mitNamen();
  L.beenden(z, 1);
  assert.equal(z.sieger, null);
  assert.equal(z.gleichstand, null);
  L.fortsetzen(z, 2);
  assert.equal(z.status, 'offen');
  L.abstimmen(z, G[0], 'kart', 1, 3);
  L.neueAbstimmung(z, ['tetris', 'kart', 'tetris', 'quatsch'], 4);
  assert.deepEqual(z.optionen, ['kart', 'tetris']);
  assert.equal(z.runde, 2);
  assert.equal(L.gesamt(z), 0);
  assert.equal(Object.keys(z.teilnehmer).length, 4, 'Namen bleiben bei neuer Abstimmung');
  L.neueAbstimmung(z, ['kart'], 5);   // zu wenig → alle Spiele
  assert.equal(z.optionen.length, 4);
});

test('Namen: säubern, doppelte nummerieren, ändern, Lehrkraft verwaltet', () => {
  const z = L.neuerZustand(0);
  assert.equal(L.nameSaeubern('  Mia  <b>!!  '), 'Mia b');
  assert.equal(L.nameSaeubern('🙂🙂'), null);
  assert.equal(L.nameSaeubern('Jean-Luc O’Neill'), 'Jean-Luc O’Neill');
  assert.equal([...L.nameSaeubern('A'.repeat(40))].length, L.NAME_MAX);
  const a = L.anmelden(z, G[0], 'Mia', 1).id;
  const b = L.anmelden(z, G[1], 'mia', 1).id;
  assert.equal(z.teilnehmer[b].name, 'mia (2)');
  assert.equal(L.anmelden(z, G[1], 'mia', 2).id, b, 'gleiches Handy = gleiche Person');
  assert.equal(z.teilnehmer[b].name, 'mia (2)', 'Nummer bleibt beim erneuten Anmelden');
  L.anmelden(z, G[1], 'Ben', 3);
  assert.equal(z.teilnehmer[b].name, 'Ben');
  assert.equal(L.anmelden(z, G[2], '  ', 3).fehler, 'name');
  const c = L.teilnehmerNeu(z, 'Ali', 4);
  assert.equal(z.teilnehmer[c].geraet, null);
  assert.ok(L.umbenennen(z, c, 'Mia', 5));
  assert.equal(z.teilnehmer[c].name, 'Mia (2)');
  L.abstimmen(z, G[0], 'kart', 1, 6);
  L.ergebnisEintragen(z, 'kart', [a, c], 7);
  assert.ok(L.entfernen(z, a, 8));
  assert.equal(L.gesamt(z), 0, 'Stimme der entfernten Person ist weg');
  assert.deepEqual(z.verlauf[0].plaetze, [null, c, null]);
});

test('Gesamtwertung: Punkte 3/2/1, Gleichstand teilt den Platz, Podest', () => {
  const { z, ids: [mia, ben, ali, lea] } = mitNamen();
  assert.ok(L.ergebnisEintragen(z, 'kart', [mia, ben, ali], 1));
  assert.ok(L.ergebnisEintragen(z, 'tetris', [ben, mia], 2));
  assert.equal(L.ergebnisEintragen(z, 'tetris', [ali, ali], 3), false, 'niemand doppelt');
  assert.equal(L.ergebnisEintragen(z, 'schach', [ali], 3), false);
  assert.equal(L.ergebnisEintragen(z, 'kart', ['t999'], 3), false);
  const w = L.wertung(z);
  // Mia 3+2 = 5 (🥇1 🥈1), Ben 2+3 = 5 (🥇1 🥈1) → gleicher Platz 1; Ali 1; Lea 0
  assert.deepEqual(w.map(r => [r.name, r.punkte, r.platz]), [['Ben', 5, 1], ['Mia', 5, 1], ['Ali', 1, 3], ['Lea', 0, 4]]);
  const p = L.podest(w);
  assert.deepEqual(p.map(s => [s.platz, s.namen]), [[1, ['Ben', 'Mia']], [3, ['Ali']]]);
  // Bei gleichen Punkten zählen mehr Goldmedaillen
  L.ergebnisEintragen(z, 'jumpnrun', [lea], 3);      // Lea 3 (🥇1)
  L.ergebnisEintragen(z, 'jumpnrun', [ali, lea], 4);  // Ali 1+3 = 4 (🥇1 🥉1), Lea 3+2 = 5 (🥇1 🥈1)
  const w2 = L.wertung(z);
  assert.equal(w2.find(r => r.name === 'Lea').platz, 1);
  assert.ok(L.ergebnisLoeschen(z, 4, 5));
  assert.equal(L.wertung(z).find(r => r.name === 'Lea').punkte, 3);
  // Handy sieht nur den eigenen Stand
  const h = L.handyAnsicht(z, G[2], 6);
  assert.equal(h.ich.name, 'Ali');
  assert.equal(h.ich.punkte, 1);
  assert.equal(h.teilnehmer, undefined);
});

test('Siegerehrung: Handys sehen ihren Platz erst nach dem Aufdecken am Beamer', () => {
  const { z, ids: [mia] } = mitNamen();
  L.ergebnisEintragen(z, 'kart', [mia], 1);
  L.lehrerAktion(z, 'feier', {}, null, 1000);
  const a = L.handyAnsicht(z, G[0], 1001);
  assert.ok(a.feier.noch > 0);
  assert.equal(a.feier.podest[0].namen[0], 'Mia');
  assert.equal(L.handyAnsicht(z, G[0], 1000 + 60000).feier.noch, 0);
  L.neueAbstimmung(z, null, 2000);
  assert.equal(L.handyAnsicht(z, G[0], 2001).feier, undefined, 'neue Abstimmung beendet die Siegerehrung');
});

test('Neuer Spieletag: von Hand oder automatisch nach 12 Stunden; Zustand wird repariert', () => {
  const { z, ids: [mia] } = mitNamen();
  L.abstimmen(z, G[0], 'kart', 1, 0);
  L.ergebnisEintragen(z, 'kart', [mia], 0);
  assert.equal(L.auffrischen(z, L.FRISCH_MS), false);
  assert.equal(L.auffrischen(z, L.FRISCH_MS + 1), true);
  assert.equal(L.gesamt(z), 0);
  assert.equal(Object.keys(z.teilnehmer).length, 0);
  assert.equal(z.verlauf.length, 0);
  assert.equal(z.runde, 2);
  const { z: z2 } = mitNamen();
  L.lehrerAktion(z2, 'neuer-tag', {}, null, 5);
  assert.equal(Object.keys(z2.teilnehmer).length, 0);
  const r = L.zustandErgaenzen({
    runde: 3, status: 'beendet', optionen: ['kart', 'x'], stimmen: { [G[0]]: 'kart', [G[1]]: 'x' },
    teilnehmer: { t4: { name: 'Mia', geraet: G[0] }, quatsch: { name: 'X' } },
    verlauf: [{ nr: 1, spiel: 'kart', plaetze: ['t4', 't9'] }, { spiel: 'schach', plaetze: [] }],
  }, 9);
  assert.deepEqual(r.optionen, L.neuerZustand(0).optionen);
  assert.deepEqual(r.stimmen, { [G[0]]: 'kart' });
  assert.deepEqual(Object.keys(r.teilnehmer), ['t4']);
  assert.equal(r.naechsteNr, 5);
  assert.deepEqual(r.verlauf.map(e => e.plaetze), [['t4', null, null]]);
});

test('Namen: gleicher Name → „Sind Sie das?“, „Ja“ übernimmt den Eintrag', () => {
  const z = L.neuerZustand(0);
  const a = L.anmelden(z, G[0], 'Mia', 1, { frage: true }).id;
  assert.deepEqual(L.anmelden(z, G[1], 'mia', 2, { frage: true }), { fehler: 'name-gleich', name: 'Mia' });
  assert.equal(L.anmelden(z, G[1], 'Mia K.', 3, { frage: true }).id !== a, true, '„Nein“ + Anfangsbuchstabe → eigener Eintrag');
  const r = L.anmelden(z, G[2], 'mia', 4, { frage: true, bestaetigt: true });
  assert.equal(r.id, a, '„Ja“ → dieses Handy übernimmt Mias Eintrag');
  assert.equal(L.teilnehmerZuGeraet(z, G[2]), a);
  assert.equal(Object.keys(z.teilnehmer).length, 2, 'Mia nur einmal');
  const b = L.anmelden(z, G[3], 'Mia', 5).id;
  assert.equal(z.teilnehmer[b].name, 'Mia (2)', 'ältere Handy-Seite ohne Rückfrage: wie bisher');
});
