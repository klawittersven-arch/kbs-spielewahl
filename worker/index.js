/*
 * Cloudflare Worker: liefert die Seiten aus (Ordner public/) und betreibt die Abstimmung.
 * Der Zustand liegt in einem einzigen Durable Object „Abstimmung“ und wird dort gespeichert.
 * Handys und Beamer fragen den Stand regelmäßig per normalem HTTPS ab (klappt auch hinter Schulfiltern).
 *
 *   GET  /api/stand?geraet=<id>              Handy: aktueller Stand (ohne Zwischenstände)
 *   POST /api/name    {geraet, name, frage?, bestaetigt?}  Handy: mit Vornamen anmelden oder Namen ändern
 *                     (frage: gleicher Name → 409 name-gleich; bestaetigt: „Ja, das bin ich“ → Eintrag übernehmen)
 *   POST /api/stimme  {geraet, runde, wahl}   Handy: Stimme abgeben oder ändern
 *   POST /api/lehrer  {pin, aktion, …}        Beamer: alles inkl. Zwischenstände und Wertung; Aktionen:
 *        beenden | fortsetzen | neu | stichwahl | losen            (Abstimmung)
 *        ergebnis | ergebnis-loeschen | feier | feier-ende          (Gesamtwertung)
 *        teilnehmer-neu | umbenennen | entfernen | neuer-tag         (Namen)
 */
import { DurableObject } from 'cloudflare:workers';
import * as L from './logik.js';

const OBJEKT_NAME = 'kbs-spielewahl';
const PIN_VERSUCHE = 5;          // falsche PIN-Eingaben, bevor für eine Minute gesperrt wird
const MAX_BODY = 2000;           // Bytes
const AKTIV_MS = 15000;          // so lange gilt ein Handy nach der letzten Abfrage als „gerade dabei“

function json(daten, status = 200) {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function body(request) {
  try {
    const t = await request.text();
    if (t.length > MAX_BODY) return null;
    const d = JSON.parse(t);
    return d && typeof d === 'object' ? d : null;
  } catch (e) {
    return null;
  }
}

function zufall(n) {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
}

export class Abstimmung extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.z = null;
    this.pinHash = null;
    this.pinFehler = 0;
    this.pinSperreBis = 0;
    this.zuletzt = new Map();   // Gerät → Zeitpunkt der letzten Abfrage (nur im Speicher)
    ctx.blockConcurrencyWhile(async () => {
      this.z = L.zustandErgaenzen(await ctx.storage.get('zustand'), Date.now());
      this.pinHash = (await ctx.storage.get('pin')) || null;
    });
  }

  async speichern() {
    await this.ctx.storage.put('zustand', this.z);
    // Aufräumen: Nach FRISCH_MS ohne Änderung werden die Stimmen gelöscht
    await this.ctx.storage.setAlarm(this.z.geaendert + L.FRISCH_MS + 60000);
  }

  async alarm() {
    if (L.auffrischen(this.z, Date.now())) await this.ctx.storage.put('zustand', this.z);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const jetzt = Date.now();
    if (L.auffrischen(this.z, jetzt)) await this.speichern();

    if (url.pathname === '/api/stand' && request.method === 'GET') {
      const g = url.searchParams.get('geraet');
      this.gesehen(g, jetzt);
      return json(L.handyAnsicht(this.z, g, jetzt));
    }

    if (url.pathname === '/api/name' && request.method === 'POST') {
      const d = await body(request);
      if (!d) return json({ fehler: 'ungueltig' }, 400);
      const r = L.anmelden(this.z, d.geraet, d.name, jetzt, { frage: d.frage === true, bestaetigt: d.bestaetigt === true });
      if (r.id) { this.gesehen(d.geraet, jetzt); await this.speichern(); }
      return json({ ok: !!r.id, fehler: r.fehler || null, name: r.name || null, stand: L.handyAnsicht(this.z, d.geraet, jetzt) }, r.id ? 200 : r.fehler === 'name-gleich' ? 409 : 400);
    }

    if (url.pathname === '/api/stimme' && request.method === 'POST') {
      const d = await body(request);
      if (!d) return json({ fehler: 'ungueltig' }, 400);
      const r = L.abstimmen(this.z, d.geraet, d.wahl, d.runde, jetzt);
      if (r === 'ok') await this.speichern();
      this.gesehen(d.geraet, jetzt);
      return json({ ok: r === 'ok', fehler: r === 'ok' ? null : r, stand: L.handyAnsicht(this.z, d.geraet, jetzt) },
        r === 'ok' ? 200 : r === 'geraet' || r === 'wahl' ? 400 : 409);
    }

    if (url.pathname === '/api/lehrer' && request.method === 'POST') {
      const d = await body(request);
      if (!d) return json({ fehler: 'ungueltig' }, 400);
      const p = await this.pinPruefen(d.pin);
      if (p !== 'ok') return json({ fehler: p, eingerichtet: this.pinEingerichtet() }, p === 'gesperrt' ? 429 : 401);
      const r = d.aktion ? L.lehrerAktion(this.z, d.aktion, d, zufall, jetzt) : false;
      if (r) await this.speichern();
      const antwort = L.lehrerAnsicht(this.z, this.aktiv(jetzt));
      if (typeof r === 'string') antwort.neuId = r;
      return json(antwort);
    }

    return json({ fehler: 'nicht gefunden' }, 404);
  }

  gesehen(geraet, jetzt) {
    if (L.geraetGueltig(geraet) && (this.zuletzt.has(geraet) || this.zuletzt.size < 1000)) this.zuletzt.set(geraet, jetzt);
  }

  aktiv(jetzt) {
    const s = new Set();
    for (const [g, t] of this.zuletzt) {
      if (jetzt - t < AKTIV_MS) s.add(g);
      else this.zuletzt.delete(g);
    }
    return s;
  }

  pinEingerichtet() {
    return !!(this.env.LEHRER_PIN || this.pinHash);
  }

  // 'ok' | 'falsch' | 'kurz' | 'gesperrt'
  async pinPruefen(pin) {
    pin = String(pin || '').trim().slice(0, 100);
    const jetzt = Date.now();
    if (jetzt < this.pinSperreBis) return 'gesperrt';
    let ok = false;
    if (this.env.LEHRER_PIN) {
      ok = pin === String(this.env.LEHRER_PIN).trim();
    } else if (this.pinHash) {
      ok = (await L.hashen(pin)) === this.pinHash;
    } else {
      // Erste Benutzung: Die PIN wird festgelegt
      if (pin.length < 4) return 'kurz';
      this.pinHash = await L.hashen(pin);
      await this.ctx.storage.put('pin', this.pinHash);
      return 'ok';
    }
    if (ok) { this.pinFehler = 0; return 'ok'; }
    if (++this.pinFehler >= PIN_VERSUCHE) { this.pinFehler = 0; this.pinSperreBis = jetzt + 60000; }
    return 'falsch';
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const stub = env.ABSTIMMUNG.get(env.ABSTIMMUNG.idFromName(OBJEKT_NAME));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
