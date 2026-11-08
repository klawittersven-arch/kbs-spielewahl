# KBS Spielewahl

Die Klasse stimmt mit dem Smartphone ab, welches KBS-Spiel gespielt wird:
**KBS Jump-’n’-Run!**, **KBS-Kart!**, **KBS Tetris** oder **KBS-Cannonhill**.
Der Laptop am Beamer zeigt den QR-Code, die Stimmen live und am Ende den Sieger mit Konfetti.
Es muss nichts installiert werden, und die SuS brauchen weder Anmeldung noch Namen.

| | Adresse |
|---|---|
| **Handys** (QR-Code) | https://kbs-spielewahl.klawittersven.workers.dev/ |
| **Beamer** (Lehrkraft, mit PIN) | https://kbs-spielewahl.klawittersven.workers.dev/beamer |

Der QR-Code bleibt **immer derselbe** (auch für spätere Abstimmungen). Er liegt als Bild in
`qr/qr-spielewahl.png`, z. B. für eine Folie oder einen Aushang.

## Einrichtung (einmalig)

1. **Mit Cloudflare verbinden** – genauso wie beim Tetris-Turnier und beim KI-Workshop: Im
   Cloudflare-Dashboard unter **Workers & Pages** eine neue Anwendung erstellen und dabei das
   GitHub-Repository `kbs-spielewahl` importieren. Der Name der Anwendung muss **kbs-spielewahl**
   lauten (so steht es in `wrangler.jsonc`), dann stimmen die Adressen oben. Branch: **main**.
   Danach geht jede Änderung nach ca. einer Minute automatisch online.
2. **PIN festlegen:** Beim ersten Öffnen von `/beamer` wird eine Lehrkraft-PIN festgelegt
   (mindestens 4 Zeichen). Der Laptop merkt sich die PIN. Nur mit PIN sieht man die Zwischenstände
   und kann die Abstimmung beenden oder neu starten. *PIN vergessen?* Im Cloudflare-Dashboard bei der
   Anwendung unter Einstellungen → Variablen und Geheimnisse ein Geheimnis (Secret) **`LEHRER_PIN`**
   mit der neuen PIN anlegen – sie gilt dann statt der alten.
3. **Einmal testen:** `/beamer` am Laptop öffnen, mit einem Handy den QR-Code scannen, abstimmen,
   am Beamer **Abstimmung beenden** drücken.

## Ablauf im Unterricht

1. Laptop an den Beamer, `/beamer` öffnen, **F** (oder F11) für Vollbild.
2. Die SuS scannen den QR-Code und tippen ihr Lieblingsspiel an. Jedes Handy hat **eine Stimme**
   und kann bis zum Ende **umentscheiden** („✓ Deine Stimme ist angekommen …“).
3. Am Beamer wachsen die Balken live mit; das führende Spiel bekommt eine Krone 👑.
   Mit **V** lässt sich der Zwischenstand verbergen (nur die Gesamtzahl der Stimmen bleibt sichtbar),
   damit niemand einfach der Mehrheit folgt.
4. **Enter** = Abstimmung beenden. Trommelwirbel 🥁 – dann erscheint der Sieger mit Konfetti.
   Die Handys zeigen das Ergebnis kurz danach („🎉 Deine Wahl hat gewonnen!“).
5. **▶ … starten** öffnet die Lehrer-Seite des gewonnenen Spiels in einem neuen Tab.
6. Für die nächste Runde: **Neue Abstimmung** (N). Dabei lässt sich auswählen, welche Spiele zur
   Wahl stehen (z. B. das gerade gespielte weglassen). Alle Handys, auf denen die Seite noch offen
   ist, springen automatisch zur neuen Abstimmung; wer die Seite geschlossen hat, scannt einfach
   denselben QR-Code noch einmal.

**Gleichstand:** Der Beamer zeigt die gleichauf liegenden Spiele. Dann entweder
**⚔️ Stichwahl** (neue Abstimmung nur zwischen diesen Spielen) oder **🎲 Los entscheiden lassen**
(Lichtlauf über die Spiele, der beim ausgelosten Sieger stehen bleibt).
**Weiter abstimmen** öffnet eine versehentlich beendete Abstimmung wieder, die Stimmen bleiben erhalten.

### Tasten am Beamer

| Taste | Funktion |
|---|---|
| Enter | Abstimmung beenden |
| V | Zwischenstand verbergen / zeigen |
| N | Neue Abstimmung (mit Auswahl der Spiele) |
| F | Vollbild |

## Spiele, Texte und Links ändern

Alles steht in **`public/js/spiele.js`** (Name, eine Zeile Beschreibung, Farbe, Clip, Link zur
Lehrer-Seite). Die Datei gilt für Handys, Beamer und Server gleichzeitig. Auf GitHub die Datei öffnen,
auf den Stift klicken, nur den Text zwischen den Hochkommas `' … '` ändern, „Commit changes“.

Die Gameplay-Clips (`public/video/*.mp4`, je 6–9 Sekunden, stumm, 400 × 400) wurden aus
Bildschirmaufnahmen der Spiele zugeschnitten, dazu je ein Standbild (`*.jpg`). Das Standbild erscheint,
wenn ein Gerät Videos nicht automatisch abspielt (z. B. iPhone im Stromsparmodus) oder
„Bewegung reduzieren“ eingestellt ist. Alle vier Clips zusammen sind nur ca. 0,6 MB groß.

## Technik & Datenschutz

- Seiten und Abstimmungsdienst laufen auf Cloudflare (Worker + Durable Object, kostenloser Tarif).
  Handys und Beamer fragen den Stand per normalem HTTPS ab (Handys alle 2,5 s, nach dem Ende
  alle 5 s, nur solange die Seite sichtbar ist; nach 20 Minuten ohne Änderung hören sie auf).
  Das klappt auch hinter strengen Schulfiltern.
- Gespeichert wird pro Handy nur eine **zufällige Gerätekennung** und das gewählte Spiel – keine Namen,
  keine Cookies, keine fremden Schriften oder Skripte. Nach **6 Stunden ohne Änderung** werden alle
  Stimmen automatisch gelöscht, und es beginnt eine neue Abstimmung.
- Zwischenstände sieht nur der Beamer (mit PIN). Die Handys bekommen das Ergebnis erst nach dem Beenden.
- Eine Stimme pro Gerät: Wer in einem zweiten Browser oder privaten Fenster noch einmal abstimmt,
  zählt doppelt. Die Gesamtzahl am Beamer zeigt, ob das passiert ist.

### Dateien

```
public/index.html        Handy: abstimmen und Ergebnis
public/beamer.html       Beamer: QR-Code, Live-Balken, Siegerauftritt, Gleichstand
public/js/spiele.js      ← die Spiele (Namen, Texte, Farben, Clips, Links)
public/js/handy.js       Handy-Logik
public/js/beamer.js      Beamer-Logik
public/js/clip.js        Gameplay-Clips und kleine Hilfen
public/css/              Gestaltung
public/video/            Gameplay-Clips und Standbilder
public/vendor/           qrcodejs 1.0.0 (MIT-Lizenz)
worker/index.js          Cloudflare Worker + Durable Object (Speicher, PIN)
worker/logik.js          Abstimmungsregeln (ohne Cloudflare testbar)
wrangler.jsonc           Cloudflare-Konfiguration
qr/qr-spielewahl.png     QR-Code zum Ausdrucken
tests/                   automatische Tests
```

### Tests

```
cd tests && node --test logik.test.mjs          # Abstimmungsregeln
npx wrangler dev                                # im Hauptordner: lokaler Server
node tests/e2e.mjs http://127.0.0.1:8787 4711   # Browser-Durchlauf: Beamer + 3 Handys (Playwright)
```

Der Browser-Durchlauf prüft PIN, Abstimmen und Umentscheiden, Live-Zähler, verdeckten Zwischenstand,
Siegerauftritt, Gleichstand mit Los, Stichwahl und eine Abstimmung mit nur drei Spielen und legt
Bildschirmfotos in `tests/ergebnisse/` ab.

---

© 2026 Sven Klawitter
