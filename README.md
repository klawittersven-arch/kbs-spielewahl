# KBS Spielewahl

Die Klasse stimmt mit dem Smartphone ab, welches KBS-Spiel gespielt wird:
**KBS Jump-’n’-Run!**, **KBS-Kart!**, **KBS Tetris** oder **KBS-Cannonhill**.
Der Laptop am Beamer zeigt den QR-Code, die Stimmen live und am Ende den Sieger mit Konfetti.
Es muss nichts installiert werden.

Wahlweise (Schalter am Beamer) gibt es eine **Gesamtwertung über mehrere Spiele**: Die SuS geben
dann einmal ihren Vornamen ein (gibt es ihn schon, fragt das Handy „Bist du das?“: **Ja** übernimmt den Eintrag, **Nein** bittet um den Anfangsbuchstaben des Nachnamens), die Lehrkraft trägt nach jedem Spiel die Plätze 1–3 ein, und am Ende
gibt es eine **Siegerehrung auf dem Treppchen**. Ohne diesen Schalter brauchen die SuS keinen Namen.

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

## Namen & Gesamtwertung (wahlweise)

Für einen Spieletag mit mehreren Spielen und Runden. **Vor dem Scannen** am Beamer unten
**„👤 Namen & Gesamtwertung“** auf **an** stellen (Standard: aus). Die Einstellung bleibt gespeichert.

1. **Einmal am Anfang:** Nach dem Scannen gibt jede*r einen Vornamen ein (gleiche Namen werden
   durchnummeriert: „Mia“, „Mia (2)“). Das Handy merkt sich den Namen, für jede weitere Abstimmung
   muss niemand etwas neu eingeben. Oben auf dem Handy steht der eigene Stand: Medaillen, Punkte, Platz.
   Am Beamer steht neben der Stimmenzahl, wie viele dabei sind.
2. **Nach jedem Spiel:** **🏅 Ergebnis eintragen** (E) – das gerade gewählte Spiel ist vorgewählt.
   Dann die Namen nacheinander antippen: erst 🥇, dann 🥈, dann 🥉 (nochmal antippen = zurücknehmen;
   🥈/🥉 dürfen fehlen, z. B. bei einem Finale mit zwei Personen). Wer kein Handy hat, lässt sich im
   selben Fenster mit Namen hinzufügen.
3. **🏆 Gesamtwertung** (W): Rangliste (🥇 = 3, 🥈 = 2, 🥉 = 1 Punkt; bei gleicher Punktzahl entscheiden
   mehr Gold-, dann Silbermedaillen, sonst gleicher Platz) und rechts der Verlauf aller Spiele.
   Ein falsch eingetragenes Ergebnis mit ✕ löschen. **Name anklicken** = umbenennen oder entfernen.
4. **🏆 Siegerehrung:** Das Treppchen deckt Platz 3, 2 und 1 nacheinander auf, dann Konfetti.
   Danach zeigt jedes Handy den eigenen Platz. **Fertig** beendet die Siegerehrung.
5. **Neuer Spieletag …** löscht alle Namen, Ergebnisse und Stimmen (mit Rückfrage). Das passiert auch
   automatisch nach 12 Stunden ohne Aktivität. Die Handys schlagen beim nächsten Mal den zuletzt
   benutzten Namen vor.

Wird der Schalter ausgeschaltet, bleiben Namen und Wertung gespeichert (nur ausgeblendet) und sind
beim Wiedereinschalten wieder da.

### Tasten am Beamer

| Taste | Funktion |
|---|---|
| Enter | Abstimmung beenden |
| V | Zwischenstand verbergen / zeigen |
| N | Neue Abstimmung (mit Auswahl der Spiele) |
| E | Ergebnis eines Spiels eintragen (nur mit Gesamtwertung) |
| W | Gesamtwertung zeigen / schließen (Esc = zurück) |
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
- Gespeichert wird pro Handy nur eine **zufällige Gerätekennung** und das gewählte Spiel – keine Cookies,
  keine fremden Schriften oder Skripte. **Nur mit eingeschalteter Gesamtwertung** kommen der Vorname und
  die eingetragenen Platzierungen dazu. Nach **12 Stunden ohne Änderung** wird alles automatisch gelöscht
  (neuer Spieletag); „Neuer Spieletag …“ löscht sofort.
- Zwischenstände und die vollständige Rangliste sieht nur der Beamer (mit PIN). Die Handys bekommen das
  Abstimmungsergebnis erst nach dem Beenden und von der Wertung nur den eigenen Stand (bei der
  Siegerehrung zusätzlich die Namen auf dem Treppchen).
- Eine Stimme pro Gerät: Wer in einem zweiten Browser oder privaten Fenster noch einmal abstimmt,
  zählt doppelt. Die Gesamtzahl am Beamer zeigt, ob das passiert ist.

### Dateien

```
public/index.html        Handy: (Name,) abstimmen, Ergebnis, eigener Stand, Siegerehrung
public/beamer.html       Beamer: QR-Code, Live-Balken, Siegerauftritt, Gleichstand, Gesamtwertung, Treppchen
public/js/spiele.js      ← die Spiele (Namen, Texte, Farben, Clips, Links)
public/js/handy.js       Handy-Logik
public/js/beamer.js      Beamer-Logik
public/js/clip.js        Gameplay-Clips und kleine Hilfen
public/css/              Gestaltung
public/video/            Gameplay-Clips und Standbilder
public/vendor/           qrcodejs 1.0.0 (MIT-Lizenz)
worker/index.js          Cloudflare Worker + Durable Object (Speicher, PIN)
worker/logik.js          Regeln für Abstimmung, Namen und Gesamtwertung (ohne Cloudflare testbar)
wrangler.jsonc           Cloudflare-Konfiguration
qr/qr-spielewahl.png     QR-Code zum Ausdrucken
tests/                   automatische Tests
```

### Tests

```
cd tests && node --test logik.test.mjs          # Regeln für Abstimmung, Namen und Wertung
npx wrangler dev                                # im Hauptordner: lokaler Server
node tests/e2e.mjs http://127.0.0.1:8787 4711   # Browser-Durchlauf: Beamer + 3 Handys (Playwright)
```

Der Browser-Durchlauf prüft PIN, Abstimmen und Umentscheiden, Live-Zähler, verdeckten Zwischenstand,
Siegerauftritt, Gleichstand mit Los, Stichwahl, eine Abstimmung mit nur drei Spielen und – mit
eingeschalteter Gesamtwertung – Namenseingabe, zwei eingetragene Ergebnisse (auch mit einem Namen ohne
Handy), Umbenennen, Rangliste, Siegerehrung auf Beamer und Handy, neuen Spieletag und das Ausschalten.
Bildschirmfotos landen in `tests/ergebnisse/`.

---

© 2026 Sven Klawitter
