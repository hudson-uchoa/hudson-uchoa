// Draws every image of the profile README as an animated SVG.
// No dependencies: `node scripts/build-assets.mjs` rewrites assets/*.svg.
// The numbers in the telemetry images come from data/stats.json, which
// scripts/fetch-stats.mjs refreshes.
//
// The animations are CSS inside each SVG, so they run when GitHub shows the
// file through <img>, and they stop for readers who ask for reduced motion.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../assets/', import.meta.url));
const STATS = JSON.parse(readFileSync(new URL('../data/stats.json', import.meta.url), 'utf8'));

const NAME = 'Hudson Uchoa';
const TAGLINE = 'Full-stack developer · São José dos Campos, Brazil';
const TYPED = 'building software that orbits real life';

const C = {
  bg: '#090B1A',
  sky: '#151A45',
  surface: '#0D1024',
  border: '#2A2F5C',
  nebulaA: '#4B3BB8',
  nebulaB: '#8A2F7A',
  text: '#EEF0FF',
  muted: '#A4A9D1',
  accent: '#A99BFF',
  star: '#FFD27A',
  aurora: '#5FE0B4',
};
const SANS = "'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
const MONO = "ui-monospace, 'Cascadia Code', 'SF Mono', Consolas, Menlo, monospace";

// A small seeded generator, so every build draws the same sky.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (value) => Number(value.toFixed(2));
const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const MOTION = `
  @keyframes twinkle { 0%, 100% { opacity: 0.25 } 50% { opacity: 1 } }
  @keyframes spin { to { transform: rotate(360deg) } }
  @keyframes drift { to { transform: translateX(var(--drift)) } }
  .t1 { animation: twinkle 3.1s ease-in-out infinite }
  .t2 { animation: twinkle 4.7s ease-in-out infinite }
  .t3 { animation: twinkle 6.3s ease-in-out infinite }
  @media (prefers-reduced-motion: reduce) {
    * { animation: none !important }
    .cover, .transient { display: none }
  }`;

function svg(width, height, title, style, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
<title>${esc(title)}</title>
<style>${MOTION}${style}
</style>
${body}
</svg>
`;
}

// `skip(x, y)` keeps stars out of an area, so none reads as punctuation
// next to a number.
function stars(random, count, width, height, { minR = 0.6, maxR = 1.9, color = '#FFFFFF', skip } = {}) {
  let out = '';
  for (let i = 0; i < count; i += 1) {
    const x = n(random() * width);
    const y = n(random() * height);
    const r = n(minR + random() * (maxR - minR));
    const layer = 1 + Math.floor(random() * 3);
    const delay = n(-random() * 6);
    if (skip?.(x, y)) continue;
    out += `<circle class="t${layer}" style="animation-delay:${delay}s" cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  }
  return out;
}

// A four-point sparkle centred on (x, y), the shape of a lit star.
function sparkle(x, y, r, fill = C.star) {
  const q = n(r * 0.3);
  return `<path fill="${fill}" d="M${x} ${y - r}Q${x + q} ${y - q} ${x + r} ${y}Q${x + q} ${y + q} ${x} ${y + r}Q${x - q} ${y + q} ${x - r} ${y}Q${x - q} ${y - q} ${x} ${y - r}Z"/>`;
}

// The night panel behind the wide images: a gradient, two nebulae, clipped
// to rounded corners so it sits well on a light page too.
function sky(id, width, height, nebulae, edge = C.border) {
  const clouds = nebulae
    .map(([cx, cy, r, color, opacity], i) => `<radialGradient id="${id}n${i}"><stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`)
    .join('');
  const fills = nebulae
    .map(([cx, cy, r], i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}n${i})"/>`)
    .join('');
  return {
    defs: `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.sky}"/><stop offset="1" stop-color="${C.bg}"/></linearGradient>
<clipPath id="${id}c"><rect width="${width}" height="${height}" rx="24"/></clipPath>${clouds}`,
    open: `<g clip-path="url(#${id}c)"><rect width="${width}" height="${height}" fill="url(#${id}g)"/>${fills}`,
    close: `</g><rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="24" fill="none" stroke="${edge}"/>`,
  };
}

// A planet: a shaded disc whose bands drift sideways, with an optional ring
// and moons. Everything is sized from the radius.
function planet(id, cx, cy, r, look) {
  const { light, dark, band, ring, moons = [], tilt = -18, spin = 26 } = look;
  const random = seeded(look.seed);
  const span = r * 4;
  let bands = '';
  for (let i = 0; i < 7; i += 1) {
    const y = n(cy - r + (i + 0.5) * ((2 * r) / 7) + (random() - 0.5) * r * 0.12);
    const h = n(r * (0.07 + random() * 0.13));
    const wave = n(r * (0.05 + random() * 0.07));
    const opacity = n(0.2 + random() * 0.35);
    // Two identical periods, so shifting by one period loops without a seam.
    let d = `M${cx - r - span} ${y}`;
    for (let k = 0; k < 8; k += 1) {
      const x0 = cx - r - span + (k * span) / 2;
      d += `Q${n(x0 + span / 8)} ${n(y - wave)} ${n(x0 + span / 4)} ${y}Q${n(x0 + (3 * span) / 8)} ${n(y + wave)} ${n(x0 + span / 2)} ${y}`;
    }
    bands += `<path d="${d}" fill="none" stroke="${band}" stroke-width="${h}" stroke-linecap="round" opacity="${opacity}"/>`;
  }
  const defs = `<radialGradient id="${id}b" cx="0.35" cy="0.3" r="0.9"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
<radialGradient id="${id}s" cx="0.3" cy="0.25" r="0.95"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.28"/><stop offset="0.45" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#03040C" stop-opacity="0.72"/></radialGradient>
<radialGradient id="${id}h"><stop offset="0.72" stop-color="${light}" stop-opacity="0.34"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
<clipPath id="${id}d"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>${ring ? `<linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ring}" stop-opacity="0.15"/><stop offset="0.5" stop-color="${ring}" stop-opacity="0.95"/><stop offset="1" stop-color="${ring}" stop-opacity="0.15"/></linearGradient>` : ''}`;
  const rx = n(r * 1.78);
  const ry = n(r * 0.42);
  const ringWidth = n(r * 0.13);
  // The wide ring and a thin one outside it; sweep 1 is the half behind the disc.
  const half = (sweep, scale, width, opacity) => `<path d="M${n(cx - rx * scale)} ${cy}A${n(rx * scale)} ${n(ry * scale)} 0 0 ${sweep} ${n(cx + rx * scale)} ${cy}" fill="none" stroke="url(#${id}r)" stroke-width="${width}" opacity="${opacity}" transform="rotate(${tilt} ${cx} ${cy})"/>`;
  const back = ring ? half(1, 1, ringWidth, 0.55) + half(1, 1.15, n(r * 0.03), 0.35) : '';
  const front = ring ? half(0, 1, ringWidth, 1) + half(0, 1.15, n(r * 0.03), 0.7) : '';
  const orbiting = moons
    .map(([distance, size, seconds, color, start]) => `<g style="transform-origin:${cx}px ${cy}px;animation:spin ${seconds}s linear infinite;animation-delay:${-start}s"><circle cx="${n(cx + r * distance)}" cy="${cy}" r="${n(r * size)}" fill="${color}"/></g>`)
    .join('');
  const body = `<circle cx="${cx}" cy="${cy}" r="${n(r * 1.3)}" fill="url(#${id}h)"/>${back}
<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}b)"/>
<g clip-path="url(#${id}d)"><g style="--drift:${n(span / 2)}px;animation:drift ${spin}s linear infinite">${bands}</g></g>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}s)"/>${front}${orbiting}`;
  return { defs, body };
}

function hero() {
  const W = 1200;
  const H = 400;
  const random = seeded(20261005);
  const panel = sky('h', W, H, [
    [150, 60, 420, C.nebulaA, 0.3],
    [760, 380, 380, C.nebulaB, 0.24],
    [1080, 120, 300, C.nebulaA, 0.2],
  ]);
  const world = planet('hp', 968, 206, 112, {
    seed: 7,
    light: '#C3B8FF',
    dark: '#3A2A9E',
    band: '#EDE9FF',
    ring: C.star,
    moons: [[1.52, 0.085, 31, '#EEF0FF', 9]],
    tilt: -18,
    spin: 30,
  });
  const textX = 72;
  const pill = { x: textX, y: 286, w: 590, h: 54 };
  const typedX = pill.x + 52;
  const travel = Math.ceil(TYPED.length * 13.2);
  const style = `
  @keyframes shoot { 0% { transform: translate(0, 0); opacity: 0 } 1.5% { opacity: 1 } 9% { transform: translate(430px, 250px); opacity: 0 } 100% { transform: translate(430px, 250px); opacity: 0 } }
  @keyframes type { 0% { transform: translateX(0) } 36% { transform: translateX(${travel}px) } 100% { transform: translateX(${travel}px) } }
  @keyframes blink { 0%, 49% { opacity: 1 } 50%, 100% { opacity: 0 } }
  .shoot { opacity: 0; animation: shoot 12s linear infinite }
  .cover { transform: translateX(${travel}px); animation: type 11s steps(${TYPED.length}, end) infinite }
  .cursor { animation: blink 1s step-end infinite }`;
  const meteor = (x, y, delay) => `<g class="shoot transient" style="animation-delay:${delay}s"><line x1="${x - 88}" y1="${y - 51}" x2="${x}" y2="${y}" stroke="url(#hm)" stroke-width="2.2" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="2.6" fill="${C.star}"/></g>`;
  const body = `<defs>${panel.defs}${world.defs}
<linearGradient id="hm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.star}" stop-opacity="0"/><stop offset="1" stop-color="${C.star}"/></linearGradient>
<linearGradient id="hn" x1="0" y1="0" x2="0" y2="1"><stop offset="0.35" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C3B8FF"/></linearGradient>
<clipPath id="hpill"><rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="14"/></clipPath></defs>
${panel.open}
${stars(random, 150, W, H, { skip: (x, y) => x > 56 && x < 690 && y > 84 && y < 256 })}
${meteor(470, 34, 1.5)}${meteor(640, 10, 7.5)}
${world.body}
${sparkle(1120, 62, 15)}${sparkle(742, 96, 7)}${sparkle(820, 332, 9)}
<text x="${textX}" y="112" font-family="${MONO}" font-size="19" letter-spacing="3" fill="${C.accent}">HELLO, WORLD. I AM</text>
<text x="${textX - 3}" y="196" font-family="${SANS}" font-size="78" font-weight="700" fill="url(#hn)">${esc(NAME)}</text>
<text x="${textX}" y="244" font-family="${SANS}" font-size="25" fill="${C.muted}">${esc(TAGLINE)}</text>
<rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="14" fill="${C.surface}" stroke="${C.border}"/>
<text x="${pill.x + 20}" y="${pill.y + 35}" font-family="${MONO}" font-size="21" fill="${C.aurora}">&gt;</text>
<text x="${typedX}" y="${pill.y + 35}" font-family="${MONO}" font-size="21" fill="${C.text}">${esc(TYPED)}</text>
<g clip-path="url(#hpill)"><g class="cover"><rect x="${typedX}" y="${pill.y + 2}" width="${pill.w}" height="${pill.h - 4}" fill="${C.surface}"/><rect class="cursor" x="${typedX + 2}" y="${pill.y + 15}" width="11" height="25" rx="2" fill="${C.accent}"/></g></g>
${panel.close}`;
  return svg(W, H, `${NAME} — ${TAGLINE}`, style, body);
}

// A section title: the words on a dark plate, so they read on a light page
// too, with a comet crossing the line behind it. Shown at a fixed width, so
// the words keep their size on a phone.
function title(label) {
  const W = 560;
  const H = 64;
  const mid = H / 2;
  const plate = { w: Math.round(label.length * 12.2 + 52), h: 46 };
  const left = (W - plate.w) / 2;
  const style = `
  @keyframes fly { from { transform: translateX(-140px) } to { transform: translateX(${W + 140}px) } }
  .comet { animation: fly 6s linear infinite }`;
  const body = `<defs><linearGradient id="dl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.accent}" stop-opacity="0"/><stop offset="0.5" stop-color="${C.accent}" stop-opacity="0.9"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></linearGradient>
<linearGradient id="dt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.star}" stop-opacity="0"/><stop offset="1" stop-color="${C.star}"/></linearGradient></defs>
<rect x="0" y="${mid - 0.75}" width="${W}" height="1.5" fill="url(#dl)"/>
<g class="comet transient"><rect x="-90" y="${mid - 1.25}" width="90" height="2.5" rx="1.25" fill="url(#dt)"/><circle cx="0" cy="${mid}" r="3.4" fill="${C.star}"/></g>
<g class="t1">${sparkle(n(left - 22), mid, 8)}</g><g class="t2">${sparkle(n(left + plate.w + 22), mid, 8)}</g>
<rect x="${left}" y="${mid - plate.h / 2}" width="${plate.w}" height="${plate.h}" rx="14" fill="${C.surface}" stroke="${C.border}" stroke-width="1.5"/>
<text x="${W / 2}" y="${mid + 8.5}" text-anchor="middle" font-family="${SANS}" font-size="24" font-weight="700" fill="${C.text}">${esc(label)}</text>`;
  return svg(W, H, label, style, body);
}

// The stack, drawn as four constellations. Coordinates are relative to each
// group's corner; a label sits centred under its star.
const CONSTELLATIONS = [
  ['Languages', 44, [['TypeScript', 58, 60], ['JavaScript', 198, 36], ['Python', 112, 150], ['PHP', 226, 196]]],
  ['Front end & mobile', 334, [['React', 46, 44], ['React Native', 184, 84], ['Expo', 70, 184], ['HTML & CSS', 206, 214]]],
  ['Back end', 624, [['FastAPI', 62, 36], ['Node.js', 204, 66], ['Laravel', 92, 166], ['Slim', 214, 206]]],
  ['Data & tooling', 906, [['PostgreSQL', 54, 36], ['MySQL', 196, 48], ['Redis', 108, 124], ['SQLite', 224, 134], ['Docker', 56, 214], ['Git', 190, 224]]],
];

function constellation() {
  const W = 1200;
  const H = 430;
  const top = 112;
  const random = seeded(424242);
  const panel = sky('c', W, H, [
    [220, 420, 400, C.nebulaA, 0.24],
    [960, 20, 380, C.nebulaB, 0.2],
  ]);
  const style = `
  @keyframes draw { from { stroke-dashoffset: 900 } }
  @keyframes pulse { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.28) } }
  .line { stroke-dasharray: 900; animation: draw 3.2s ease-out backwards }
  .node { transform-box: fill-box; transform-origin: center; animation: pulse 3.6s ease-in-out infinite }`;
  let groups = '';
  CONSTELLATIONS.forEach(([title, ox, points], g) => {
    const path = points.map(([, x, y], i) => `${i === 0 ? 'M' : 'L'}${ox + x} ${top + y}`).join('');
    const nodes = points
      .map(([label, x, y], i) => `<g class="node" style="animation-delay:${n(-(g * 0.7 + i * 0.45))}s">${sparkle(ox + x, top + y, i === 0 ? 11 : 8.5)}</g>
<text x="${ox + x}" y="${top + y + 32}" text-anchor="middle" font-family="${SANS}" font-size="19" fill="${C.text}" stroke="${C.bg}" stroke-width="6" stroke-linejoin="round" stroke-opacity="0.85" paint-order="stroke">${esc(label)}</text>`)
      .join('\n');
    groups += `<text x="${ox + 130}" y="70" text-anchor="middle" font-family="${MONO}" font-size="16" letter-spacing="2.5" fill="${C.accent}">${esc(title.toUpperCase())}</text>
<path class="line" style="animation-delay:${n(g * 0.5)}s" d="${path}" fill="none" stroke="${C.accent}" stroke-width="1.4" stroke-opacity="0.55" stroke-linejoin="round"/>
${nodes}
`;
  });
  const body = `<defs>${panel.defs}</defs>
${panel.open}
${stars(random, 110, W, H, { maxR: 1.5 })}
${groups}${panel.close}`;
  const names = CONSTELLATIONS.map(([title, , points]) => `${title}: ${points.map(([label]) => label).join(', ')}`).join('. ');
  return svg(W, H, `The stack as four constellations. ${names}.`, style, body);
}

const PLANETS = {
  bytewatch: { seed: 23, light: '#8FE9F5', dark: '#0C4E63', band: '#D9FBFF', moons: [[1.5, 0.12, 14, '#EEF0FF', 3]], spin: 20 },
  taskmate: { seed: 37, light: '#8CF0C6', dark: '#0E5A43', band: '#E1FFF3', moons: [[1.42, 0.1, 11, '#FFD27A', 1], [1.78, 0.07, 19, '#EEF0FF', 8]], spin: 28 },
  contacts: { seed: 41, light: '#9CC2FF', dark: '#1B3F8F', band: '#E4EEFF', ring: '#C8A6FF', tilt: 14, spin: 22 },
  magic: { seed: 53, light: '#FFA9E6', dark: '#7A1F66', band: '#FFE3F7', moons: [[1.55, 0.11, 16, '#C8A6FF', 5]], spin: 18 },
  transportadora: { seed: 67, light: '#FFC08F', dark: '#8C3A14', band: '#FFE9D6', ring: '#FFA47A', tilt: -30, spin: 26 },
};

// The Pawlaris app icon: the paw-star mark on its night sky. The geometry is
// the project's own master, spec/brand/icon.svg in hudson-uchoa/pawlaris.
const PAW_PAD = 'M256 262C300 262 340 300 366 340C392 380 372 430 326 430C300 430 282 414 256 414C230 414 212 430 186 430C140 430 120 380 146 340C172 300 212 262 256 262Z';
const PAW_TOES = [[108, 264, 50, -14], [184, 156, 58, -5], [330, 150, 75.4, 5], [404, 264, 50, 14]];
const PAW_DUST = [[58, 70, 3, 0.7], [452, 96, 2.5, 0.6], [96, 420, 2, 0.5], [430, 400, 3, 0.65], [250, 44, 2, 0.5], [476, 250, 2, 0.45], [36, 250, 2.5, 0.5], [380, 470, 2, 0.4], [150, 480, 2.5, 0.45]];

// The icon as a tile of the given size with its corner at (x, y).
function pawTile(x, y, tile) {
  const corner = n(tile * 0.226);
  const scale = tile / 512;
  const toes = PAW_TOES
    .map(([tx, ty, r, turn], i) => `<g class="toe" style="animation-delay:${n(-i * 0.95)}s"><g transform="rotate(${turn} ${tx} ${ty})">${sparkle(tx, ty, r)}</g></g>`)
    .join('');
  const dust = PAW_DUST
    .map(([dx, dy, r, opacity], i) => `<circle class="t${1 + (i % 3)}" style="animation-delay:${n(-i * 0.7)}s" cx="${dx}" cy="${dy}" r="${r}" fill="#FFFFFF" fill-opacity="${opacity}"/>`)
    .join('');
  return {
    defs: `<radialGradient id="is" cx="50%" cy="28%" r="85%"><stop offset="0" stop-color="#1B2157"/><stop offset="1" stop-color="${C.bg}"/></radialGradient>
<linearGradient id="ip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C3B8FF"/><stop offset="1" stop-color="#7767E6"/></linearGradient>
<radialGradient id="ig"><stop offset="0" stop-color="${C.star}" stop-opacity="0.5"/><stop offset="1" stop-color="${C.star}" stop-opacity="0"/></radialGradient>
<radialGradient id="ih"><stop offset="0.62" stop-color="${C.accent}" stop-opacity="0.3"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient>
<clipPath id="ic"><rect width="512" height="512" rx="${n(corner / scale)}"/></clipPath>`,
    body: `<circle cx="${x + tile / 2}" cy="${y + tile / 2}" r="${n(tile * 0.71)}" fill="url(#ih)"/>
<g transform="translate(${x} ${y}) scale(${n(scale * 1000) / 1000})"><g clip-path="url(#ic)"><rect width="512" height="512" fill="url(#is)"/>${dust}
<g transform="translate(256 258) scale(0.66) translate(-256 -252)"><circle class="glow" cx="330" cy="150" r="118" fill="url(#ig)"/><path d="${PAW_PAD}" fill="url(#ip)"/>${toes}</g></g></g>
<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="${corner}" fill="none" stroke="${C.accent}" stroke-opacity="0.45"/>`,
  };
}

// Insurge, as its public site draws it: a violet black hole.
const INSURGE = { violet: '#7224FB', deep: '#4B0FCE', lavender: '#B895FF', glow: '#D075EF', void: '#030308' };

// The mark that products of the Insurge ecosystem carry, as a chip 26 tall
// with its corner at (x, y).
const MARK_WIDTH = 158;
const HOLE_ARC = (sweep) => `M3.5 13A9.5 2.3 0 0 ${sweep} 22.5 13`;
// The black hole, 26 across with its centre at (13, 13).
const HOLE = `<path d="${HOLE_ARC(1)}" transform="rotate(-12 13 13)" fill="none" stroke="url(#bd)" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>
<circle class="glow" cx="13" cy="13" r="7.6" fill="url(#br)"/>
<circle cx="13" cy="13" r="4.2" fill="${INSURGE.void}"/>
<path d="${HOLE_ARC(0)}" transform="rotate(-12 13 13)" fill="none" stroke="url(#bd)" stroke-width="1.8" stroke-linecap="round"/>`;
function insurgeMark(x, y) {
  return {
    defs: `<radialGradient id="br"><stop offset="0.5" stop-color="${INSURGE.deep}" stop-opacity="0"/><stop offset="0.66" stop-color="${INSURGE.glow}"/><stop offset="1" stop-color="${INSURGE.violet}" stop-opacity="0"/></radialGradient>
<linearGradient id="bd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${INSURGE.deep}"/><stop offset="0.5" stop-color="${INSURGE.violet}"/><stop offset="1" stop-color="${INSURGE.lavender}"/></linearGradient>`,
    body: `<g transform="translate(${x} ${y})"><rect x="0.5" y="0.5" width="${MARK_WIDTH - 1}" height="25" rx="12.5" fill="${C.surface}" stroke="${INSURGE.violet}" stroke-width="1.2"/>
${HOLE}
<text x="29" y="17.5" font-family="${SANS}" font-size="12.5" fill="${C.muted}">powered by <tspan font-weight="700" fill="${C.text}">Insurge</tspan></text></g>`,
  };
}

// name, kind, what it is, stack. The file name picks the planet; Pawlaris
// has its own icon instead and carries the Insurge mark.
const PROJECTS = {
  pawlaris: ['Pawlaris', 'Mobile app', 'Self-hosted, offline-first pet care for a household: tasks, medication, walks and who did what. Built in the open, spec first.', ['TypeScript', 'React Native', 'Python', 'FastAPI', 'PostgreSQL']],
  bytewatch: ['ByteWatch', 'Discord bot', 'A Discord bot that tracks coding and study sessions, projects, and how much of the work leaned on AI assistants, with a weekly ranking.', ['Python', 'SQLite', 'Discord']],
  taskmate: ['TaskMate', 'Web app', 'A to-do app with accounts, full task management and status counters, shipped as a Docker Compose stack.', ['PHP', 'Slim', 'React', 'PostgreSQL', 'Redis', 'Docker']],
  contacts: ['Multi Contact Management', 'Web app', 'People and their contacts, with authentication, soft deletes, statistics by country and a countries API.', ['PHP', 'Laravel', 'MariaDB', 'Bootstrap']],
  magic: ['Magic API', 'REST API', 'A JWT-protected REST API for Magic: The Gathering sets and cards, object-oriented and nearly framework-free, with a cached public listing.', ['PHP', 'Slim', 'MySQL']],
  transportadora: ['API Transportadora', 'REST API', 'A REST API for a freight carrier, built as the closing project of the fourth module at Resilia.', ['JavaScript', 'Node.js', 'Express', 'SQLite']],
};

// Breaks text into lines of at most `limit` characters, at spaces.
function wrap(text, limit) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines.length - 1;
    if (lines[last] && lines[last].length + 1 + word.length > limit) lines.push(word);
    else lines[last] += (lines[last] ? ' ' : '') + word;
  }
  return lines;
}

// Chips along the bottom edge of a card: they flow left to right and wrap.
// A chip is a label, or the Insurge mark when it has none.
function chipRows(labels, W, H, pad, withMark = false) {
  const chips = labels.map((label) => ({ label, w: Math.round(label.length * 7.6 + 20) }));
  if (withMark) chips.push({ w: MARK_WIDTH });
  const rows = [[]];
  let used = 0;
  for (const chip of chips) {
    if (used > 0 && used + chip.w > W - 2 * pad) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push({ ...chip, x: pad + used });
    used += chip.w + 8;
  }
  const drawn = rows
    .flatMap((row, i) => {
      const y = H - pad - 26 - (rows.length - 1 - i) * 34;
      return row.map((chip) => chip.label
        ? `<rect x="${chip.x + 0.5}" y="${y + 0.5}" width="${chip.w - 1}" height="25" rx="12.5" fill="${C.surface}" fill-opacity="0.7" stroke="${C.border}"/>
<text x="${chip.x + chip.w / 2}" y="${y + 17.5}" text-anchor="middle" font-family="${MONO}" font-size="12.5" fill="${C.muted}">${esc(chip.label)}</text>`
        : insurgeMark(chip.x, y).body);
    })
    .join('\n');
  return { drawn, top: H - pad - 26 - (rows.length - 1) * 34 };
}

// A project as a card: its world in the corner, what it is, and its stack as
// chips along the bottom. Shown at a fixed width, so two sit side by side on
// a desktop and they stack, still readable, on a phone.
function card(file) {
  const [name, kind, text, stack] = PROJECTS[file];
  const W = 480;
  const H = 316;
  const pad = 28;
  const look = PLANETS[file];
  const random = seeded(name.length * 131 + text.length);
  const panel = sky('k', W, H, [
    [400, 70, 230, look?.light ?? C.accent, 0.2],
    [40, 346, 270, C.nebulaA, 0.22],
  ]);
  const world = look ? planet('kp', 400, 70, 34, look) : pawTile(366, 36, 68);
  const mark = look ? null : insurgeMark(0, 0);
  const lines = wrap(text, 52);
  if (lines.length > 3) throw new Error(`${name}: the description needs ${lines.length} lines, the card holds 3`);

  const { drawn, top } = chipRows(stack, W, H, pad, Boolean(mark));
  if (top < 160 + (lines.length - 1) * 25 + 12) throw new Error(`${name}: the stack runs into the description`);
  const words = lines
    .map((line, i) => `<text x="${pad}" y="${160 + i * 25}" font-family="${SANS}" font-size="17" fill="${C.text}" fill-opacity="0.86">${esc(line)}</text>`)
    .join('\n');
  const style = `
  @keyframes shine { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.14) } }
  @keyframes breathe { 0%, 100% { opacity: 0.7 } 50% { opacity: 1 } }
  .toe { transform-box: fill-box; transform-origin: center; animation: shine 3.8s ease-in-out infinite }
  .glow { animation: breathe 3.8s ease-in-out infinite }`;
  const body = `<defs>${panel.defs}${world.defs}${mark?.defs ?? ''}</defs>
${panel.open}
${stars(random, 130, W, H, { maxR: 1.4, skip: (x, y) => y > 98 || (x < 200 && y > 36 && y < 70) })}
${world.body}
<text x="${pad}" y="58" font-family="${MONO}" font-size="12.5" letter-spacing="2.2" fill="${C.accent}">${esc(kind.toUpperCase())}</text>
<text x="${pad - 1}" y="126" font-family="${SANS}" font-size="30" font-weight="700" fill="${C.text}">${esc(name)}</text>
${words}
${drawn}
${panel.close}`;
  return svg(W, H, `${name}, a ${kind}. ${text} Built with ${stack.join(', ')}.`, look ? '' : style, body);
}

// The prose of the page, as cards in the shape of the project cards: a
// label, a title, the words, and chips or a drawing in the room left over.
const NOTE_HEIGHT = 336;
function note({ label, title, paragraphs, ghost = '', emblem, chips = [], art = '', tint = C.accent, accent = C.accent, edge = C.border }) {
  const W = 480;
  const H = NOTE_HEIGHT;
  const pad = 28;
  const random = seeded(title.length * 977 + paragraphs[0].length);
  const panel = sky('k', W, H, [
    [400, 70, 230, tint, 0.2],
    [40, H + 30, 270, C.nebulaA, 0.22],
  ], edge);
  let y = 121;
  const words = paragraphs
    .flatMap((text, p) => {
      if (p > 0) y += 10;
      return wrap(text, 52).map((line) => {
        y += 25;
        return `<text x="${pad}" y="${y}" font-family="${SANS}" font-size="17" fill="${C.text}" fill-opacity="0.86">${esc(line)}</text>`;
      });
    })
    .join('\n');
  const row = chips.length > 0 ? chipRows(chips, W, H, pad) : null;
  const floor = row ? row.top - 12 : H - pad;
  if (y > floor) throw new Error(`${title}: the words end at ${y}, the card has room down to ${floor}`);
  const style = `
  @keyframes pulse { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.28) } }
  @keyframes flow { to { stroke-dashoffset: -22 } }
  @keyframes breathe { 0%, 100% { opacity: 0.7 } 50% { opacity: 1 } }
  .node { transform-box: fill-box; transform-origin: center; animation: pulse 3.6s ease-in-out infinite }
  .flow { stroke-dasharray: 2 9; animation: flow 1.6s linear infinite }
  .glow { animation: breathe 3.8s ease-in-out infinite }`;
  const body = `<defs>${panel.defs}${emblem?.defs ?? ''}
<radialGradient id="nw" cx="0.5" cy="0" r="1"><stop offset="0" stop-color="#3A2A9E"/><stop offset="1" stop-color="#151A45"/></radialGradient>
<radialGradient id="na"><stop offset="0.955" stop-color="${C.accent}" stop-opacity="0.5"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient></defs>
${panel.open}
${stars(random, 130, W, H, { maxR: 1.4, skip: (sx, sy) => sy > 98 || (sx < 200 && sy > 36 && sy < 70) })}
${ghost ? `<text x="${W - pad}" y="86" text-anchor="end" font-family="${MONO}" font-size="64" font-weight="700" fill="${tint}" fill-opacity="0.17">${esc(ghost)}</text>` : ''}${emblem?.body ?? ''}
${art}
<text x="${pad}" y="58" font-family="${MONO}" font-size="12.5" letter-spacing="2.2" fill="${accent}">${esc(label.toUpperCase())}</text>
<text x="${pad - 1}" y="112" font-family="${SANS}" font-size="30" font-weight="700" fill="${C.text}">${esc(title)}</text>
${words}
${row?.drawn ?? ''}
${panel.close}`;
  return svg(W, H, `${title}. ${paragraphs.join(' ')}`, style, body);
}

// Under the origin card: the curve of a planet and a launch leaving it.
const LAUNCH = `<circle cx="240" cy="${NOTE_HEIGHT + 492}" r="566" fill="url(#na)"/>
<circle cx="240" cy="${NOTE_HEIGHT + 492}" r="540" fill="url(#nw)"/>
<path class="flow" d="M176 286Q292 214 400 222" fill="none" stroke="${C.star}" stroke-width="2" stroke-linecap="round" stroke-opacity="0.8"/>
<circle cx="176" cy="286" r="3" fill="${C.star}"/>
<g class="node">${sparkle(404, 221, 10)}</g>
<text x="28" y="262" font-family="${MONO}" font-size="12.5" fill="${C.muted}">23.19° S  45.88° W</text>`;

// Under the crew card: the five of them as a constellation.
const CREW = [['Aurora', 64, 262], ['Asteria', 152, 244], ['Aelin', 240, 268], ['Andrômeda', 328, 242], ['Katarina', 416, 264]];
const CREW_ART = `<path d="${CREW.map(([, x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('')}" fill="none" stroke="${C.accent}" stroke-width="1.3" stroke-opacity="0.55" stroke-linejoin="round"/>
${CREW.map(([name, x, y], i) => `<g class="node" style="animation-delay:${n(-i * 0.7)}s">${sparkle(x, y, 8)}</g>
<text x="${x}" y="${y + 27}" text-anchor="middle" font-family="${SANS}" font-size="14" fill="${C.text}">${esc(name)}</text>`).join('\n')}`;

const VIOLET = { tint: INSURGE.violet, accent: INSURGE.lavender, edge: INSURGE.violet };
const NOTES = {
  'log-origin': { label: 'Log 01', ghost: '01', title: 'Origin', art: LAUNCH, paragraphs: [
    "I'm Hudson, a full-stack developer from São José dos Campos — Brazil's aerospace city, which may explain the theme.",
  ] },
  'log-trajectory': { label: 'Log 02', ghost: '02', title: 'Trajectory', paragraphs: [
    "I got here in 2021 through Resilia's web development course, building my first pages in HTML, CSS and JavaScript.",
    'The orbit has widened since: REST APIs in PHP with Laravel and Slim, services in Node.js, bots in Python, and now a React Native app with a FastAPI and PostgreSQL back end.',
  ] },
  'log-method': { label: 'Log 03', ghost: '03', title: 'How I build', paragraphs: [
    'I like software that survives real life: offline-first, safe to retry, tested before it is written.',
    'Lately I build spec-first with AI agents. I decide what the product should do; one agent writes and reviews the spec, another implements it test-first, and every review is public in the repository.',
  ] },
  'log-crew': { label: 'Log 04', ghost: '04', title: 'Crew', art: CREW_ART, paragraphs: [
    'At home there are four cats and a dog: Aurora, Asteria, Aelin, Andrômeda and Katarina. The space theme was never really a choice.',
  ] },
  'insurge-studio': { ...VIOLET, label: 'Insurge', title: 'The studio', chips: ['custom systems', 'integrations', 'mobile apps', 'AI agents'],
    emblem: { defs: insurgeMark(0, 0).defs, body: `<g transform="translate(352 18) scale(4)">${HOLE}</g>` },
    paragraphs: [
      'Insurge is the software studio I am helping get off the ground: custom systems, integrations, mobile apps and AI agents for businesses that have outgrown off-the-shelf software.',
    ] },
  'insurge-orbyta': { ...VIOLET, label: 'Orbyta', title: 'The ecosystem',
    emblem: planet('kp', 404, 70, 28, { seed: 72, light: '#B895FF', dark: '#4B0FCE', band: '#E9DDFF', moons: [[1.6, 0.13, 12, '#EEF0FF', 2], [2.05, 0.09, 20, '#D075EF', 9]], spin: 22 }),
    paragraphs: [
      'Its own products live in Orbyta, a system of seven planets around a black hole. Each planet runs one part of an operation, each moon is one of its modules, and all of it is still under construction.',
      'What joins its ecosystem carries a powered by Insurge mark, starting with Pawlaris: a project of my own that is becoming part of it.',
    ] },
};

// A few centred lines on a small night panel: the quote, and how to reach me.
function plate(lines, quote = false) {
  const W = 560;
  const H = 52 + lines.length * 28;
  const random = seeded(lines[0].length * 53);
  const panel = sky('q', W, H, [
    [70, 0, 230, C.nebulaA, 0.34],
    [520, H, 210, C.nebulaB, 0.24],
  ]);
  const words = lines
    .map((line, i) => `<text x="${W / 2}" y="${48 + i * 28}" text-anchor="middle" font-family="${SANS}" font-size="${quote ? 19 : 17}"${quote ? ' font-style="italic"' : ''} fill="${C.text}">${esc(line)}</text>`)
    .join('\n');
  const marks = quote
    ? `<text x="26" y="74" font-family="Georgia, 'Times New Roman', serif" font-size="84" fill="${C.accent}" fill-opacity="0.5">“</text>`
    : '';
  const body = `<defs>${panel.defs}</defs>
${panel.open}
${stars(random, 60, W, H, { maxR: 1.4, skip: (x, y) => x > 28 && x < W - 28 && y > 20 && y < H - 16 })}
${marks}<g class="t2">${sparkle(W - 34, 28, 7)}</g><g class="t3">${sparkle(quote ? W - 58 : 34, quote ? H - 24 : H - 28, 4.5, C.accent)}</g>
${words}
${panel.close}`;
  return svg(W, H, lines.join(' '), '', body);
}

// The grade is the one the widely used github-readme-stats card gives
// (anuraghazra/github-readme-stats, src/calculateRank.js, MIT), fed with
// all-time commits: each count is squashed to 0..1, weighted and averaged.
function grade(stats) {
  const halving = (x) => 1 - 2 ** -x;
  const saturating = (x) => x / (1 + x);
  const score =
    (2 * halving(stats.commits / 1000) +
      3 * halving(stats.pullRequests / 50) +
      halving(stats.issues / 25) +
      halving(stats.reviews / 2) +
      4 * saturating(stats.stars / 50) +
      saturating(stats.followers / 10)) /
    12;
  const percentile = (1 - score) * 100;
  const levels = [[1, 'S'], [12.5, 'A+'], [25, 'A'], [37.5, 'A-'], [50, 'B+'], [62.5, 'B'], [75, 'B-'], [87.5, 'C+'], [100, 'C']];
  return { level: levels.find(([limit]) => percentile <= limit)[1], score };
}

const count = (value) => value.toLocaleString('en-US');

function telemetry() {
  const W = 1200;
  const H = 360;
  const random = seeded(31337);
  const panel = sky('t', W, H, [
    [200, 215, 330, C.nebulaA, 0.34],
    [1040, 380, 360, C.nebulaB, 0.2],
  ]);
  const { level, score } = grade(STATS);
  const cx = 200;
  const cy = 216;
  const r = 90;
  const around = n(2 * Math.PI * r);
  const lit = n(around * score);
  const readouts = [
    [STATS.commits, 'Commits, all time'],
    [STATS.pullRequests, 'Pull requests'],
    [STATS.stars, 'Stars earned'],
    [STATS.commitsLastYear, 'Commits, last 12 months'],
    [STATS.followers, 'Followers'],
    [STATS.repositories, 'Public repositories'],
  ];
  const columns = [424, 716, 952];
  const rows = [184, 290];
  const style = `
  @keyframes fill { from { stroke-dasharray: 0 ${around} } }
  .arc { animation: fill 2.6s ease-out backwards }`;
  const cells = readouts
    .map(([value, label], i) => {
      const x = columns[i % 3];
      const y = rows[Math.floor(i / 3)];
      return `<g class="t${1 + (i % 3)}" style="animation-delay:${n(-i * 0.8)}s">${sparkle(x - 24, y - 17, 8)}</g>
<text x="${x}" y="${y}" font-family="${SANS}" font-size="48" font-weight="700" fill="${C.text}">${count(value)}</text>
<text x="${x}" y="${y + 30}" font-family="${SANS}" font-size="19" fill="${C.muted}">${esc(label)}</text>`;
    })
    .join('\n');
  const body = `<defs>${panel.defs}
<linearGradient id="ta" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.star}"/><stop offset="1" stop-color="${C.accent}"/></linearGradient>
<radialGradient id="td" cx="0.35" cy="0.3" r="0.9"><stop offset="0" stop-color="#2A2470"/><stop offset="1" stop-color="${C.surface}"/></radialGradient></defs>
${panel.open}
${stars(random, 110, W, H, { maxR: 1.5, skip: (x, y) => x > 380 && y > 120 && y < 336 })}
<text x="72" y="66" font-family="${MONO}" font-size="16" letter-spacing="2.5" fill="${C.accent}">FLIGHT TELEMETRY</text>
<text x="1128" y="66" text-anchor="end" font-family="${MONO}" font-size="14" fill="${C.muted}">public activity on GitHub · refreshed every hour</text>
<circle cx="${cx}" cy="${cy}" r="${r - 14}" fill="url(#td)"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.border}" stroke-width="10"/>
<circle class="arc" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#ta)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${lit} ${around}" transform="rotate(-90 ${cx} ${cy})"/>
<g style="transform-origin:${cx}px ${cy}px;animation:spin 18s linear infinite"><circle cx="${cx}" cy="${cy - r - 22}" r="6" fill="${C.text}"/></g>
<text x="${cx}" y="${cy + 18}" text-anchor="middle" font-family="${SANS}" font-size="74" font-weight="700" fill="${C.text}">${esc(level)}</text>
<text x="${cx}" y="${cy + 48}" text-anchor="middle" font-family="${MONO}" font-size="14" letter-spacing="3" fill="${C.muted}">GRADE</text>
${cells}
${panel.close}`;
  const spoken = readouts.map(([value, label]) => `${label}: ${count(value)}`).join('. ');
  return svg(W, H, `Flight telemetry. Grade ${level}. ${spoken}.`, style, body);
}

const SPECTRUM = ['#A99BFF', '#5FE0B4', '#FFD27A', '#FFA9E6', '#8FE9F5', '#FFC08F', '#9CC2FF', '#A4A9D1'];

function spectrum() {
  const W = 1200;
  const H = 216;
  const random = seeded(2718);
  const panel = sky('s', W, H, [
    [980, 20, 340, C.nebulaA, 0.26],
    [160, 240, 300, C.nebulaB, 0.2],
  ]);
  const total = STATS.languages.reduce((sum, language) => sum + language.bytes, 0);
  const shown = STATS.languages.slice(0, 7);
  const rest = STATS.languages.slice(7).reduce((sum, language) => sum + language.bytes, 0);
  if (rest > 0) shown.push({ name: 'Other', bytes: rest });
  const bar = { x: 72, y: 88, w: 1056, h: 20 };
  const percent = (bytes) => {
    const value = (bytes / total) * 100;
    return value < 0.1 ? '<0.1%' : `${value.toFixed(1)}%`;
  };
  let x = bar.x;
  const segments = shown
    .map((language, i) => {
      const width = (language.bytes / total) * bar.w;
      const piece = `<rect x="${n(x)}" y="${bar.y}" width="${n(width + 0.5)}" height="${bar.h}" fill="${SPECTRUM[i]}"/>`;
      x += width;
      return piece;
    })
    .join('');
  const legend = shown
    .map((language, i) => {
      const lx = bar.x + (i % 4) * 264;
      const ly = 152 + Math.floor(i / 4) * 36;
      return `<circle cx="${lx + 7}" cy="${ly - 6.5}" r="7" fill="${SPECTRUM[i]}"/>
<text x="${lx + 24}" y="${ly}" font-family="${SANS}" font-size="19" fill="${C.text}">${esc(language.name)}<tspan dx="9" font-family="${MONO}" font-size="16" fill="${C.muted}">${esc(percent(language.bytes))}</tspan></text>`;
    })
    .join('\n');
  const style = `
  @keyframes sweep { from { transform: translateX(-260px) } to { transform: translateX(1300px) } }
  .sweep { animation: sweep 7s linear infinite }`;
  const body = `<defs>${panel.defs}
<clipPath id="sb"><rect x="${bar.x}" y="${bar.y}" width="${bar.w}" height="${bar.h}" rx="${bar.h / 2}"/></clipPath>
<linearGradient id="sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs>
${panel.open}
${stars(random, 80, W, H, { maxR: 1.5, skip: (x, y) => y > 122 && y < 196 })}
<text x="72" y="60" font-family="${MONO}" font-size="16" letter-spacing="2.5" fill="${C.accent}">SPECTRUM</text>
<text x="1128" y="60" text-anchor="end" font-family="${MONO}" font-size="14" fill="${C.muted}">languages by bytes of code in public repositories</text>
<g clip-path="url(#sb)">${segments}<rect class="sweep transient" x="0" y="${bar.y}" width="200" height="${bar.h}" fill="url(#sw)"/></g>
${legend}
${panel.close}`;
  const spoken = shown.map((language) => `${language.name} ${percent(language.bytes)}`).join(', ');
  return svg(W, H, `Languages by bytes of code in public repositories: ${spoken}.`, style, body);
}

// Insurge and Orbyta, its product system, as the studio's public site
// describes them: a violet black hole with seven planets in orbit, and one
// moon per module of each product.
const ORBITS = [[170, 70], [260, 108], [345, 150]];
// name, what it runs, moons, orbit, angle in degrees, light and dark colour
const ORBYTA = [
  ['Heimdall', 'accounts', 5, 2, -140, '#FFD27A', '#9A5B12'],
  ['Mercúrio', 'orders', 5, 2, -40, '#FFC08F', '#8C3A14'],
  ['Eco', 'support', 7, 2, 90, '#8CF0C6', '#0E5A43'],
  ['Muninn', 'tax records', 5, 1, 155, '#9CC2FF', '#1B3F8F'],
  ['Têmis', 'freight', 5, 1, 25, '#FFA9E6', '#7A1F66'],
  ['Huginn', 'assistant', 3, 0, 200, '#C3B8FF', '#3A2A9E'],
  ['Íris', 'tickets', 4, 0, -20, '#8FE9F5', '#0C4E63'],
];

function insurge() {
  const W = 1200;
  const H = 470;
  const cx = 850;
  const cy = 232;
  const random = seeded(7224);
  const panel = sky('i', W, H, [
    [cx, cy, 430, INSURGE.violet, 0.3],
    [120, 60, 340, INSURGE.deep, 0.3],
    [300, 480, 320, C.nebulaB, 0.16],
  ]);
  const disc = { rx: 108, ry: 25, tilt: -12 };
  const arc = (sweep) => `M${cx - disc.rx} ${cy}A${disc.rx} ${disc.ry} 0 0 ${sweep} ${cx + disc.rx} ${cy}`;
  const turned = `transform="rotate(${disc.tilt} ${cx} ${cy})"`;
  const style = `
  @keyframes flow { to { stroke-dashoffset: -96 } }
  @keyframes swell { 0%, 100% { opacity: 0.75 } 50% { opacity: 1 } }
  .flow { stroke-dasharray: 30 66; animation: flow 3.4s linear infinite }
  .swell { animation: swell 5s ease-in-out infinite }`;
  const orbits = ORBITS
    .map(([rx, ry]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${INSURGE.lavender}" stroke-opacity="0.3" stroke-dasharray="2 7" stroke-linecap="round"/>`)
    .join('');
  let gradients = '';
  const moonCount = ORBYTA.reduce((sum, [, , moons]) => sum + moons, 0);
  const planets = ORBYTA
    .map(([name, role, moons, orbit, angle, light, dark], i) => {
      const [rx, ry] = ORBITS[orbit];
      const x = n(cx + rx * Math.cos((angle * Math.PI) / 180));
      const y = n(cy + ry * Math.sin((angle * Math.PI) / 180));
      gradients += `<radialGradient id="io${i}" cx="0.35" cy="0.3" r="0.9"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`;
      let ring = '';
      for (let m = 0; m < moons; m += 1) {
        const turn = (m / moons) * 2 * Math.PI;
        ring += `<circle cx="${n(x + 25 * Math.cos(turn))}" cy="${n(y + 25 * Math.sin(turn))}" r="2.3" fill="${C.text}"/>`;
      }
      const label = `fill="${C.text}" stroke="${C.bg}" stroke-width="5" stroke-linejoin="round" stroke-opacity="0.85" paint-order="stroke"`;
      return `<circle cx="${x}" cy="${y}" r="25" fill="none" stroke="${INSURGE.lavender}" stroke-opacity="0.18"/>
<g style="transform-origin:${x}px ${y}px;animation:spin ${14 + i * 3}s linear infinite">${ring}</g>
<circle cx="${x}" cy="${y}" r="13" fill="url(#io${i})"/>
<text x="${x}" y="${y + 47}" text-anchor="middle" font-family="${SANS}" font-size="18" font-weight="600" ${label}>${esc(name)}</text>
<text x="${x}" y="${y + 64}" text-anchor="middle" font-family="${MONO}" font-size="12.5" fill="${C.muted}">${esc(role)}</text>`;
    })
    .join('\n');
  const pill = { x: 72, y: 352, w: 312, h: 52 };
  const body = `<defs>${panel.defs}${gradients}
<radialGradient id="ih"><stop offset="0.3" stop-color="${INSURGE.violet}" stop-opacity="0.55"/><stop offset="1" stop-color="${INSURGE.violet}" stop-opacity="0"/></radialGradient>
<radialGradient id="ir"><stop offset="0.6" stop-color="${INSURGE.deep}" stop-opacity="0"/><stop offset="0.7" stop-color="${INSURGE.glow}"/><stop offset="0.82" stop-color="${INSURGE.violet}" stop-opacity="0.85"/><stop offset="1" stop-color="${INSURGE.violet}" stop-opacity="0"/></radialGradient>
<linearGradient id="id" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${INSURGE.deep}"/><stop offset="0.45" stop-color="${INSURGE.violet}"/><stop offset="0.8" stop-color="${INSURGE.glow}"/><stop offset="1" stop-color="${INSURGE.lavender}"/></linearGradient></defs>
${panel.open}
${stars(random, 130, W, H, { maxR: 1.6, skip: (x, y) => (x < 500 && y > 80 && y < 420) || (x > 700 && y < 70) })}
${orbits}
<circle class="swell" cx="${cx}" cy="${cy}" r="120" fill="url(#ih)"/>
<path d="${arc(1)}" ${turned} fill="none" stroke="url(#id)" stroke-width="9" stroke-linecap="round" opacity="0.6"/>
<circle cx="${cx}" cy="${cy}" r="60" fill="url(#ir)"/>
<circle cx="${cx}" cy="${cy}" r="39" fill="${INSURGE.void}"/>
<path d="${arc(0)}" ${turned} fill="none" stroke="url(#id)" stroke-width="11" stroke-linecap="round"/>
<path class="flow" d="${arc(0)}" ${turned} fill="none" stroke="${C.text}" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round"/>
${planets}
<text x="1128" y="52" text-anchor="end" font-family="${MONO}" font-size="14" fill="${C.muted}">ORBYTA · ${ORBYTA.length} planets · ${moonCount} moons · under construction</text>
<text x="72" y="116" font-family="${MONO}" font-size="16" letter-spacing="2.5" fill="${INSURGE.lavender}">THE STUDIO I BUILD WITH</text>
<text x="68" y="196" font-family="${SANS}" font-size="78" font-weight="700" fill="${C.text}">Insurge</text>
<text x="72" y="242" font-family="${SANS}" font-size="23" fill="${C.text}">Custom software, against the generic.</text>
<text x="72" y="284" font-family="${SANS}" font-size="18" fill="${C.muted}">Systems, integrations, mobile apps and AI agents,</text>
<text x="72" y="309" font-family="${SANS}" font-size="18" fill="${C.muted}">made to fit how a business really runs.</text>
<rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="14" fill="${C.surface}" stroke="${INSURGE.violet}" stroke-width="1.5"/>
<text x="${pill.x + 20}" y="${pill.y + 34}" font-family="${MONO}" font-size="20" fill="${INSURGE.lavender}">&gt;</text>
<text x="${pill.x + 50}" y="${pill.y + 34}" font-family="${MONO}" font-size="20" fill="${C.text}">insurge.pages.dev</text>
${panel.close}`;
  const spoken = ORBYTA.map(([name, role, moons]) => `${name} (${role}, ${moons} moons)`).join(', ');
  return svg(W, H, `Insurge: custom software, against the generic. Orbyta, its product system, drawn as a violet black hole with seven planets in orbit: ${spoken}.`, style, body);
}

function pill(label) {
  const W = Math.round(64 + label.length * 9.6);
  const H = 44;
  const body = `<rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="21.25" fill="${C.surface}" stroke="${C.accent}" stroke-width="1.5"/>
<g class="t2">${sparkle(26, 22, 8)}</g>
<text x="44" y="27.5" font-family="${SANS}" font-size="16" font-weight="600" fill="${C.text}">${esc(label)}</text>`;
  return svg(W, H, label, '', body);
}

function footer() {
  const W = 1200;
  const H = 230;
  const random = seeded(99);
  const panel = sky('f', W, H, [
    [600, 300, 520, C.nebulaA, 0.34],
    [140, 10, 300, C.nebulaB, 0.18],
  ]);
  const cx = 600;
  const cy = 1090;
  const r = 930;
  const style = `
  @keyframes pass { from { transform: rotate(-22deg) } to { transform: rotate(22deg) } }
  .satellite { transform-origin: ${cx}px ${cy}px; animation: pass 16s linear infinite }`;
  const body = `<defs>${panel.defs}
<radialGradient id="fw" cx="0.5" cy="0" r="1"><stop offset="0" stop-color="#3A2A9E"/><stop offset="1" stop-color="#151A45"/></radialGradient>
<radialGradient id="fa" cx="0.5" cy="0.5" r="0.5"><stop offset="0.975" stop-color="${C.accent}" stop-opacity="0.55"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient></defs>
${panel.open}
${stars(random, 90, W, 150, { skip: (x, y) => x > 300 && x < 900 && y > 52 && y < 130 })}
<circle cx="${cx}" cy="${cy}" r="${r + 24}" fill="url(#fa)"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#fw)"/>
<g class="satellite transient"><circle cx="${cx}" cy="${cy - r - 34}" r="3.6" fill="${C.star}"/><rect x="${cx - 13}" y="${cy - r - 35.2}" width="26" height="2.4" rx="1.2" fill="${C.star}" opacity="0.55"/></g>
<text x="${cx}" y="84" text-anchor="middle" font-family="${SANS}" font-size="30" font-weight="700" fill="${C.text}">Thanks for stopping by. Clear skies.</text>
<text x="${cx}" y="120" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${C.muted}">every animation here is an SVG drawn by a script in this repository</text>
${panel.close}`;
  return svg(W, H, 'Thanks for stopping by. Clear skies.', style, body);
}

mkdirSync(OUT, { recursive: true });
const files = {
  'hero.svg': hero(),
  'constellation.svg': constellation(),
  'footer.svg': footer(),
  'telemetry.svg': telemetry(),
  'quote.svg': plate(['Change starts with you. It starts with me.', 'It starts with all of us.'], true),
  'contact.svg': plate(wrap('The quickest way to reach me is LinkedIn. Questions about a repository are welcome in its issues, and a star on anything you found useful keeps the lights on up here.', 60)),
  'insurge.svg': insurge(),
  'spectrum.svg': spectrum(),
  'pill-repositories.svg': pill('All repositories'),
  'pill-insurge.svg': pill('Insurge'),
  'pill-linkedin.svg': pill('LinkedIn'),
  'pill-instagram.svg': pill('Instagram'),
};
const TITLES = { mission: 'Mission log', insurge: 'Home system: Insurge', stack: 'The stack, as a constellation', telemetry: 'Flight telemetry', projects: 'Projects in orbit', contact: 'Open a channel' };
for (const [name, label] of Object.entries(TITLES)) files[`title-${name}.svg`] = title(label);
for (const name of Object.keys(PROJECTS)) files[`card-${name}.svg`] = card(name);
for (const [name, spec] of Object.entries(NOTES)) files[`${name}.svg`] = note(spec);
for (const [name, content] of Object.entries(files)) {
  writeFileSync(OUT + name, content);
  console.log(`${String(content.length).padStart(6)} bytes  assets/${name}`);
}
