/*
 * Durchlauf im echten Browser (Playwright): Beamer + 3 Handys.
 *   1. Lokal starten:   npx wrangler dev          (im Hauptordner)
 *   2. Test:            node tests/e2e.mjs [http://127.0.0.1:8787] [PIN]
 * Bildschirmfotos landen in tests/ergebnisse/.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium, devices } = createRequire(import.meta.url)('playwright');

const BASIS = process.argv[2] || 'http://127.0.0.1:8787';
const PIN = process.argv[3] || '4711';
const OUT = fileURLToPath(new URL('./ergebnisse/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const fehler = [];
const beobachten = (p, name) => {
  p.on('pageerror', e => fehler.push(`${name}: ${e.message}`));
  // 401 vor der PIN-Eingabe ist erwartet
  p.on('console', m => { if (m.type() === 'error' && !/status of 401/.test(m.text())) fehler.push(`${name}: ${m.text()}`); });
};

// Beamer
const bctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const beamer = await bctx.newPage();
beobachten(beamer, 'beamer');
await beamer.goto(BASIS + '/beamer');
await beamer.waitForSelector('#pinBox:not([hidden])');
await beamer.fill('#pin', PIN);
await beamer.press('#pin', 'Enter');
await beamer.waitForSelector('#pinBox', { state: 'hidden' });
// Saubere Ausgangslage, auch nach einem abgebrochenen Testlauf: ohne Namen, offene Abstimmung
for (const [aktion, extra] of [['neuer-tag'], ['modus', { mitNamen: false }]]) {
  await fetch(BASIS + '/api/lehrer', { method: 'POST', body: JSON.stringify({ pin: PIN, aktion, ...extra }) });
}
await beamer.reload();
await beamer.waitForSelector('#haupt:not([hidden])');
await beamer.waitForSelector('#qr img', { state: 'attached' });

// Falscher PIN wird abgewiesen
const falsch = await (await fetch(BASIS + '/api/lehrer', { method: 'POST', body: JSON.stringify({ pin: 'falsch!' }) })).status;
assert.equal(falsch, 401, 'falsche PIN muss abgewiesen werden');

// Neue Abstimmung mit allen Spielen (der Dialog schlägt sonst die zuletzt gewählten vor)
async function alleNeu() {
  await beamer.keyboard.press('n');
  for (const cb of await beamer.$$('#neuAuswahl input')) await cb.check();
  await beamer.click('#neuOk');
}
await alleNeu();
await beamer.waitForFunction(() => document.querySelector('#gesamt').textContent === '0');

// Handys
const handys = [];
for (let i = 0; i < 3; i++) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  beobachten(p, 'handy' + (i + 1));
  await p.goto(BASIS + '/');
  await p.waitForSelector('#wahl:not([hidden]) .karte');
  handys.push(p);
}
const mp4 = await handys[0].evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.4D401E"'));
console.log('H.264 im Test-Browser:', mp4 || 'nein (es wird das Standbild gezeigt)');

await handys[0].screenshot({ path: OUT + 'h-01-auswahl.png' });
await handys[0].click('.karte[data-id="kart"]');
await handys[1].click('.karte[data-id="tetris"]');
await handys[2].click('.karte[data-id="tetris"]');
await handys[2].click('.karte[data-id="kart"]');   // umentschieden
await handys[2].waitForSelector('#status.ok');
assert.match(await handys[2].textContent('#status'), /KBS-Kart!/);
await handys[2].screenshot({ path: OUT + 'h-02-abgestimmt.png' });

await beamer.waitForFunction(() => document.querySelector('#gesamt').textContent === '3');
await beamer.waitForFunction(() => document.querySelector('.spiel[data-id="kart"] .zahl').textContent === '2');
assert.ok(await beamer.$('.spiel.vorn[data-id="kart"]'), 'Kart muss vorn liegen');
await beamer.waitForTimeout(800);
await beamer.screenshot({ path: OUT + 'b-01-live.png' });

// Zwischenstand verbergen
await beamer.keyboard.press('v');
assert.equal(await beamer.textContent('.spiel[data-id="kart"] .zahl'), '?');
await beamer.screenshot({ path: OUT + 'b-02-verdeckt.png' });
await beamer.keyboard.press('v');

// Beenden → Trommelwirbel → Sieger
await beamer.keyboard.press('Enter');
await beamer.waitForSelector('#trommel:not([hidden])');
await handys[0].waitForSelector('#spannung:not([hidden])', { timeout: 6000 });
await handys[0].screenshot({ path: OUT + 'h-03-trommel.png' });
await beamer.waitForSelector('#sieg:not([hidden])', { timeout: 6000 });
assert.match(await beamer.textContent('#siegKarte'), /KBS-Kart!/);
assert.equal(await beamer.getAttribute('#btnStart', 'href'), 'https://kbs-kart.klawittersven.workers.dev/lehrer');
await beamer.waitForTimeout(1200);
await beamer.screenshot({ path: OUT + 'b-03-sieger.png' });
await handys[0].waitForSelector('#ausgang:not([hidden])', { timeout: 8000 });
assert.match(await handys[0].textContent('#deine'), /Deine Wahl hat gewonnen/);
assert.match(await handys[1].textContent('#deine'), /Du hattest KBS Tetris gewählt/);
await handys[0].waitForTimeout(600);
await handys[0].screenshot({ path: OUT + 'h-04-ergebnis.png' });

// Gleichstand → Los
await beamer.click('#btnNeu2');
await beamer.click('#neuOk');
await handys[0].waitForSelector('#wahl:not([hidden]) .karte:not(.an)', { timeout: 8000 });
await handys[0].click('.karte[data-id="jumpnrun"]');
await handys[1].click('.karte[data-id="cannonhill"]');
await handys[1].waitForSelector('#status.ok');
await beamer.waitForFunction(() => document.querySelector('#gesamt').textContent === '2');
await beamer.keyboard.press('Enter');
await beamer.waitForSelector('#gleich:not([hidden])', { timeout: 6000 });
await beamer.screenshot({ path: OUT + 'b-04-gleichstand.png' });
await handys[2].waitForSelector('#ausgang:not([hidden])', { timeout: 8000 });
assert.match(await handys[2].textContent('#vorspann'), /Gleichstand/);
await beamer.click('#btnLos');
await beamer.waitForSelector('#gleichKarten .karte.an');
await beamer.waitForSelector('#sieg:not([hidden])', { timeout: 10000 });
assert.match(await beamer.textContent('#siegVorspann'), /LOS/);
await beamer.waitForTimeout(800);
await beamer.screenshot({ path: OUT + 'b-05-los.png' });

// Gleichstand → Stichwahl
await beamer.click('#btnNeu2');
await beamer.click('#neuOk');
await handys[0].waitForSelector('#wahl:not([hidden]) .karte:not(.an)', { timeout: 8000 });
await handys[0].click('.karte[data-id="kart"]');
await handys[1].click('.karte[data-id="tetris"]');
await handys[1].waitForSelector('#status.ok');
await beamer.waitForFunction(() => document.querySelector('#gesamt').textContent === '2');
await beamer.keyboard.press('Enter');
await beamer.waitForSelector('#gleich:not([hidden])', { timeout: 6000 });
await beamer.click('#btnStich');
await beamer.waitForSelector('#haupt:not([hidden])');
assert.equal(await beamer.$$eval('.spiel', e => e.length), 2);
assert.ok(await beamer.isVisible('#stichHinweis'));
await handys[2].waitForSelector('#stichwahl:not([hidden])', { timeout: 8000 });
assert.equal(await handys[2].$$eval('.karte', e => e.length), 2);
await handys[2].screenshot({ path: OUT + 'h-05-stichwahl.png' });
await beamer.screenshot({ path: OUT + 'b-06-stichwahl.png' });

// Neue Abstimmung mit nur 3 Spielen
await beamer.keyboard.press('n');
await beamer.uncheck('#neuAuswahl input[value="cannonhill"]');
await beamer.click('#neuOk');
await handys[0].waitForFunction(() => document.querySelectorAll('.karte').length === 3, null, { timeout: 8000 });
await handys[0].screenshot({ path: OUT + 'h-06-drei-spiele.png' });

// Der Dialog schlägt die zuletzt gewählten Spiele vor
await beamer.keyboard.press('n');
assert.equal(await beamer.$$eval('#neuAuswahl input:checked', e => e.length), 3);
await beamer.keyboard.press('Escape');
// Aufräumen: wieder alle Spiele
await alleNeu();

/* ---------- Mit Namen & Gesamtwertung ---------- */
beamer.on('dialog', d => d.accept());   // Rückfragen (confirm) bestätigen
assert.equal(await beamer.textContent('#modusText'), 'aus');
assert.ok(!(await beamer.isVisible('#btnErgebnis')), 'ohne Namen kein „Ergebnis eintragen“');
await beamer.click('#btnModus');
await beamer.waitForFunction(() => document.querySelector('#modusText').textContent === 'an');
assert.match(await beamer.textContent('#scan'), /Vornamen/);
await handys[0].waitForSelector('#anmelden:not([hidden])', { timeout: 8000 });
await handys[0].screenshot({ path: OUT + 'h-07-name.png' });
const NAMEN = ['Mia', 'Ben', 'Ali'];
for (let i = 0; i < 3; i++) {
  await handys[i].waitForSelector('#anmelden:not([hidden])', { timeout: 8000 });
  await handys[i].fill('#name', NAMEN[i]);
  await handys[i].click('#btnMitmachen');
  await handys[i].waitForSelector('#wahl:not([hidden])');
  assert.equal(await handys[i].textContent('#ichName'), NAMEN[i]);
}
await beamer.waitForFunction(() => /von 3 dabei/.test(document.querySelector('#dabei').textContent));

// Abstimmen → Kart gewinnt → Ergebnis eintragen (Kart ist vorgewählt)
await handys[0].click('.karte[data-id="kart"]');
await handys[1].click('.karte[data-id="kart"]');
await handys[1].waitForSelector('#status.ok');
await beamer.waitForFunction(() => document.querySelector('#gesamt').textContent === '2');
await beamer.keyboard.press('Enter');
await beamer.waitForSelector('#sieg:not([hidden])', { timeout: 8000 });
await beamer.click('#btnErgebnis3');
await beamer.waitForSelector('#dlgErgebnis[open]');
assert.ok(await beamer.$('.espiel.an[data-id="kart"]'), 'gewähltes Spiel ist vorgewählt');
for (const n of ['Mia', 'Ben', 'Ali']) await beamer.click(`.echip:has-text("${n}")`);
await beamer.screenshot({ path: OUT + 'b-07-ergebnis-eintragen.png' });
await beamer.click('#eOk');
await beamer.waitForSelector('#wertung:not([hidden])');
await beamer.waitForFunction(() => document.querySelector('#wListe .wz.top1 .wname')?.textContent === 'Mia');

// Zweites Spiel (Tetris): Ben 🥇, Ali 🥈, dazu Lea ohne Handy als 🥉
await beamer.keyboard.press('e');
await beamer.click('.espiel[data-id="tetris"]');
await beamer.click('.echip:has-text("Ben")');
await beamer.click('.echip:has-text("Ali")');
await beamer.fill('#eNeuName', 'Lea');
await beamer.press('#eNeuName', 'Enter');
await beamer.waitForFunction(() => document.querySelectorAll('.eplatz.voll').length === 3);
await beamer.click('#eOk');
await beamer.waitForFunction(() => !document.querySelector('#dlgErgebnis').open);
// Ben 2+3 = 5 · Mia 3 (🥇) · Ali 1+2 = 3 · Lea 1
await beamer.waitForFunction(() => [...document.querySelectorAll('#wListe .wz .wname')].map(e => e.textContent).join(',') === 'Ben,Mia,Ali,Lea');
assert.equal(await beamer.$$eval('#wVerlauf li', e => e.length), 2);
await beamer.waitForTimeout(400);
await beamer.screenshot({ path: OUT + 'b-08-gesamtwertung.png' });
await handys[1].waitForFunction(() => /Platz 1/.test(document.querySelector('#ichWertung').textContent), null, { timeout: 8000 });
await handys[1].screenshot({ path: OUT + 'h-08-eigener-stand.png' });

// Umbenennen über die Rangliste
await beamer.click('#wListe .wz:has-text("Lea")');
await beamer.fill('#pName', 'Lea M');
await beamer.click('#dlgPerson button[value="ok"]');
await beamer.waitForFunction(() => [...document.querySelectorAll('#wListe .wname')].some(e => e.textContent === 'Lea M'));

// Siegerehrung: Treppchen von Platz 3 nach 1, danach zeigen die Handys den eigenen Platz
await beamer.click('#btnFeier');
await beamer.waitForSelector('#feier:not([hidden])');
await handys[1].waitForSelector('#feier:not([hidden])', { timeout: 8000 });
await beamer.waitForFunction(() => !document.querySelector('.stufe.s1').classList.contains('zu'), null, { timeout: 9000 });
assert.equal(await beamer.textContent('.stufe.s1 .pnamen'), 'Ben');
await beamer.waitForTimeout(900);
await beamer.screenshot({ path: OUT + 'b-09-siegerehrung.png' });
await handys[1].waitForSelector('#feierErgebnis:not([hidden])', { timeout: 9000 });
assert.match(await handys[1].textContent('#feierIch'), /Platz 1/);
await handys[1].screenshot({ path: OUT + 'h-09-siegerehrung.png' });
await beamer.click('#btnFeierEnde');
await handys[1].waitForSelector('#feier[hidden]', { state: 'attached', timeout: 8000 });

// Neuer Spieletag löscht Namen und Wertung, die Einstellung bleibt
await beamer.click('#btnNeuerTag');
await beamer.waitForFunction(() => document.querySelectorAll('#wListe .wz').length === 0);
await handys[0].waitForSelector('#anmelden:not([hidden])', { timeout: 8000 });
assert.equal(await handys[0].inputValue('#name'), 'Mia', 'Name ist auf dem Handy vorausgefüllt');

// Wieder ausschalten: Handys stimmen ohne Namen ab
await beamer.keyboard.press('Escape');
await beamer.click('#btnModus');
await handys[0].waitForSelector('#wahl:not([hidden])', { timeout: 8000 });
assert.ok(await handys[0].isHidden('#ich'));
await alleNeu();

await browser.close();
if (fehler.length) {
  console.error('Fehler in der Browser-Konsole:\n' + fehler.join('\n'));
  process.exit(1);
}
console.log('Alles in Ordnung. Bildschirmfotos:', OUT);
