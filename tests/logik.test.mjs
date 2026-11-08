// Unit-Tests der Abstimmungs-Logik:  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../worker/logik.js';

const G = ['geraet-aaaa1', 'geraet-bbbb2', 'geraet-cccc3', 'geraet-dddd4'];

test('Stimme abgeben, ändern, Runde und Wahl werden geprüft', () => {
  const z = L.neuerZustand(1000);
  assert.equal(L.abstimmen(z, G[0], 'kart', 1, 1001), 'ok');
  assert.equal(L.abstimmen(z, G[0], 'tetris', 1, 1002), 'ok');
  assert.deepEqual(L.zaehlen(z), { jumpnrun: 0, kart: 0, tetris: 1, cannonhill: 0 });
  assert.equal(L.abstimmen(z, G[1], 'kart', 2, 1003), 'runde');
  assert.equal(L.abstimmen(z, G[1], 'schach', 1, 1003), 'wahl');
  assert.equal(L.abstimmen(z, 'kurz', 'kart', 1, 1003), 'geraet');
  assert.equal(L.gesamt(z), 1);
});

test('Handys sehen Zwischenstände erst nach dem Beenden, Lehrkraft immer', () => {
  const z = L.neuerZustand(0);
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
  const z = L.neuerZustand(0);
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
});

test('Fortsetzen, neue Abstimmung mit Auswahl, keine Stimmen', () => {
  const z = L.neuerZustand(0);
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
  L.neueAbstimmung(z, ['kart'], 5);   // zu wenig → alle Spiele
  assert.equal(z.optionen.length, 4);
});

test('Alte Abstimmungen werden automatisch erneuert, gespeicherter Zustand wird repariert', () => {
  const z = L.neuerZustand(0);
  L.abstimmen(z, G[0], 'kart', 1, 0);
  assert.equal(L.auffrischen(z, L.FRISCH_MS), false);
  assert.equal(L.auffrischen(z, L.FRISCH_MS + 1), true);
  assert.equal(L.gesamt(z), 0);
  assert.equal(z.runde, 2);
  const r = L.zustandErgaenzen({ runde: 3, status: 'beendet', optionen: ['kart', 'x'], stimmen: { [G[0]]: 'kart', [G[1]]: 'x' } }, 9);
  assert.deepEqual(r.optionen, L.zustandErgaenzen(null, 0).optionen);
  assert.deepEqual(r.stimmen, { [G[0]]: 'kart' });
});
