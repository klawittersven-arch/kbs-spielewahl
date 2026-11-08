/*
 * Die Spiele, zwischen denen abgestimmt wird.
 *
 * Hier lassen sich Namen, Beschreibungen, Farben und Links ändern. Die Datei wird von den
 * Handys, vom Beamer UND vom Cloudflare-Dienst gelesen – nach dem Hochladen gilt sie überall.
 *
 *   id     kurze Kennung (nur Kleinbuchstaben, Ziffern, Bindestrich) – nicht ändern,
 *          solange eine Abstimmung läuft
 *   name   wird groß angezeigt
 *   text   eine Zeile Beschreibung
 *   farbe  Farbe für Rahmen und Balken
 *   video  kurzer Gameplay-Clip (stumm, läuft in Schleife), bild = Standbild dazu
 *   link   Lehrer-Seite des Spiels: Nach der Abstimmung erscheint am Beamer
 *          der Knopf „Spiel starten“, der diese Seite öffnet (leer lassen = kein Knopf)
 */
export const SPIELE = [
  {
    id: 'jumpnrun',
    name: 'KBS Jump-’n’-Run!',
    text: 'Springen, Münzen sammeln, ab ins Ziel!',
    farbe: '#ff5a6e',
    video: 'video/jumpnrun.mp4',
    bild: 'video/jumpnrun.jpg',
    link: 'https://kbs-jumpnrun.klawittersven.workers.dev/lehrer',
  },
  {
    id: 'kart',
    name: 'KBS-Kart!',
    text: 'Rennen im Kaktus-Canyon – mit Drift & Items',
    farbe: '#ffb020',
    video: 'video/kart.mp4',
    bild: 'video/kart.jpg',
    link: 'https://kbs-kart.klawittersven.workers.dev/lehrer',
  },
  {
    id: 'tetris',
    name: 'KBS Tetris',
    text: 'Reihen löschen – das Finale läuft am Beamer',
    farbe: '#4da3ff',
    video: 'video/tetris.mp4',
    bild: 'video/tetris.jpg',
    link: 'https://tetris.klawittersven.workers.dev/',
  },
  {
    id: 'cannonhill',
    name: 'KBS-Cannonhill',
    text: 'Winkel & Kraft einstellen – triff die Kanone!',
    farbe: '#3ddc84',
    video: 'video/cannonhill.mp4',
    bild: 'video/cannonhill.jpg',
    link: 'https://kbs-cannonhill.klawittersven.workers.dev/beamer',
  },
];

export const SPIEL_IDS = SPIELE.map(s => s.id);

export function spielZuId(id) {
  return SPIELE.find(s => s.id === id) || null;
}

// So lange (ms) zeigen die Handys nach dem Beenden „Trommelwirbel …“, damit der Beamer
// das Ergebnis zuerst zeigt
export const SPANNUNG_MS = 3500;

// So lange (ms) dauert die Siegerehrung am Beamer, bis Platz 1 aufgedeckt ist;
// erst danach zeigen die Handys den eigenen Platz
export const FEIER_MS = 6500;
