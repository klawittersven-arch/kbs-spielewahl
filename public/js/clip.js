/*
 * Kleine Hilfen für Handy und Beamer: Gameplay-Clip eines Spiels als <video>.
 * Die Clips sind stumm und laufen in Schleife. Wer „Bewegung reduzieren“ eingestellt hat
 * (oder wenn das Gerät Autoplay blockiert, z. B. im iPhone-Stromsparmodus), sieht das Standbild.
 */
const ruhig = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function clip(spiel) {
  const v = document.createElement('video');
  v.className = 'video';
  v.muted = true;
  v.defaultMuted = true;
  v.loop = true;
  v.playsInline = true;
  v.setAttribute('muted', '');
  v.setAttribute('playsinline', '');
  v.setAttribute('aria-hidden', 'true');
  v.preload = ruhig ? 'none' : 'auto';
  v.poster = spiel.bild;
  v.src = spiel.video;
  if (!ruhig) {
    v.autoplay = true;
    v.setAttribute('autoplay', '');
    // manche Browser starten erst nach play()
    v.addEventListener('canplay', () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); }, { once: true });
  }
  return v;
}

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// Spielname, der nur an Leerzeichen umbricht (nicht an den Bindestrichen in „Jump-’n’-Run!“)
export function nameEl(name, cls = 'name') {
  const e = el('span', cls);
  name.split(' ').forEach((w, i) => {
    if (i) e.append(' ');
    e.append(el('span', 'wort', w));
  });
  return e;
}

export function prozent(n, gesamt) {
  return gesamt ? Math.round((n / gesamt) * 100) : 0;
}
