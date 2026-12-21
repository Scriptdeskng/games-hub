// Learning themes. Each theme gives a pool of items; a level picks some of them.
// A card's content is one of:
//   { kind: 'img',  src }      picture (Fluent 3D emoji art)
//   { kind: 'flag', src }      country flag
//   { kind: 'text', text }     a word (the name of the thing)
//   { kind: 'html', html }     drawn content (shapes, colour swatches, numbers, dots)
// Pair modes:
//   'same' - two identical cards
//   'pair' - picture on one card, its name (or another form) on the other
import content from './content.json';

const img = (theme, id) => ({ kind: 'img', src: `assets/img/${theme}_${id}.webp` });
const text = t => ({ kind: 'text', text: t });
const html = h => ({ kind: 'html', html: h });

// ---------- picture themes ----------
const PICTURE_THEMES = {
  animals:   { name: 'Animals',          pair: 'Match each animal to its name' },
  food:      { name: 'Fruit & Veg',      pair: 'Match each food to its name' },
  body:      { name: 'Body Parts',       pair: 'Match each body part to its name' },
  transport: { name: 'Transport',        pair: 'Match each vehicle to its name' },
  nature:    { name: 'Weather & Nature', pair: 'Match each picture to its name' },
  music:     { name: 'Music',            pair: 'Match each instrument to its name' },
  sports:    { name: 'Sports',           pair: 'Match each picture to its sport' },
};

function pictureTheme(key) {
  const meta = PICTURE_THEMES[key];
  return {
    key, name: meta.name,
    instructions: { same: 'Find the matching pairs', pair: meta.pair },
    items: content.pictures[key].map(({ id, label }) => ({ id, label, same: img(key, id), a: img(key, id), b: text(label) })),
  };
}

// ---------- flags ----------
const flags = {
  key: 'flags', name: 'Flags of the World',
  instructions: { same: 'Find the matching flags', pair: 'Match each flag to its country' },
  items: content.flags.map(({ id, label }) => {
    const f = { kind: 'flag', src: `assets/flags/${id}.svg` };
    return { id, label, same: f, a: f, b: text(label) };
  }),
};

// ---------- numbers ----------
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const NUM_COLORS = ['#0dbafc', '#3ad22e', '#f0434a', '#ff9123', '#9b5cf6', '#fa2b5c'];
const digit = n => html(`<div class="num" style="--c:${NUM_COLORS[n % NUM_COLORS.length]}">${n}</div>`);
// dice-style dots: up to 10, laid out in rows of up to 5
function dots(n) {
  const rows = n <= 3 ? [n] : n <= 6 ? [Math.ceil(n / 2), Math.floor(n / 2)] : n <= 10 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [];
  return html(`<div class="dots">${rows.map(r => `<div>${'<i></i>'.repeat(r)}</div>`).join('')}</div>`);
}
const numbers = {
  key: 'numbers', name: 'Numbers',
  instructions: { same: 'Find the matching counts', pair: 'Match each number to its count or word' },
  forcePair: true,
  items: Array.from({ length: 20 }, (_, i) => i + 1).map(n => ({
    id: 'n' + n, label: WORDS[n],
    same: n <= 10 ? dots(n) : text(WORDS[n]),
    a: digit(n),
    b: n <= 10 && n % 2 === 0 ? dots(n) : text(WORDS[n]),
  })),
};

// ---------- shapes ----------
const SHAPE_PATHS = {
  circle:    '<circle cx="50" cy="50" r="38"/>',
  square:    '<rect x="14" y="14" width="72" height="72" rx="6"/>',
  triangle:  '<path d="M50 10 L90 84 L10 84 Z"/>',
  rectangle: '<rect x="6" y="26" width="88" height="48" rx="5"/>',
  oval:      '<ellipse cx="50" cy="50" rx="44" ry="28"/>',
  star:      '<path d="M50 6l12.4 27.6 30 3.1-22.5 20.1 6.4 29.6L50 71.2 23.7 86.4l6.4-29.6L7.6 36.7l30-3.1z"/>',
  heart:     '<path d="M50 88S8 62 8 34c0-14 11-24 23-24 9 0 15 5 19 12 4-7 10-12 19-12 12 0 23 10 23 24 0 28-42 54-42 54z"/>',
  diamond:   '<path d="M50 6 L88 50 L50 94 L12 50 Z"/>',
  pentagon:  '<path d="M50 8 L91 38 L75 88 L25 88 L9 38 Z"/>',
  hexagon:   '<path d="M28 12 L72 12 L94 50 L72 88 L28 88 L6 50 Z"/>',
  octagon:   '<path d="M33 8 L67 8 L92 33 L92 67 L67 92 L33 92 L8 67 L8 33 Z"/>',
  crescent:  '<path d="M62 8a42 42 0 1 0 0 84a34 34 0 1 1 0-84z"/>',
  cross:     '<path d="M36 8h28v28h28v28H64v28H36V64H8V36h28z"/>',
  arrow:     '<path d="M8 38h50V16l36 34-36 34V62H8z"/>',
  trapezoid: '<path d="M28 18 L72 18 L94 82 L6 82 Z"/>',
  semicircle:'<path d="M8 70a42 42 0 0 1 84 0z"/>',
};
const SHAPE_COLORS = ['#0dbafc', '#3ad22e', '#f0434a', '#ff9123', '#9b5cf6', '#fa2b5c', '#f6cc0a', '#14b8a6'];
const shapeSvg = (k, i) => {
  const c = SHAPE_COLORS[i % SHAPE_COLORS.length];
  return html(`<svg class="shape" viewBox="0 0 100 100"><defs><linearGradient id="g${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <g fill="${c}" stroke="#fff" stroke-width="3" stroke-linejoin="round">${SHAPE_PATHS[k]}</g><g fill="url(#g${k})">${SHAPE_PATHS[k]}</g></svg>`);
};
const cap = s => s[0].toUpperCase() + s.slice(1);
const shapes = {
  key: 'shapes', name: 'Shapes',
  instructions: { same: 'Find the matching shapes', pair: 'Match each shape to its name' },
  items: Object.keys(SHAPE_PATHS).map((k, i) => ({ id: k, label: cap(k), same: shapeSvg(k, i), a: shapeSvg(k, i), b: text(cap(k)) })),
};

// ---------- colours ----------
const COLOURS = [['Red', '#e8262e'], ['Orange', '#ff8a1c'], ['Yellow', '#ffe11c'], ['Green', '#2fbf27'], ['Blue', '#1f6fe8'], ['Purple', '#8a46f0'],
  ['Pink', '#ff7eb6'], ['Brown', '#8b5a2b'], ['Black', '#22262a'], ['White', '#ffffff'], ['Grey', '#9aa5ad'], ['Light blue', '#8fd8ff'],
  ['Dark green', '#13662a'], ['Gold', '#d4a017'], ['Navy', '#1b2a6b'], ['Maroon', '#7a1530']];
const swatch = c => html(`<div class="swatch-blob" style="--c:${c}"></div>`);
const colours = {
  key: 'colours', name: 'Colours',
  instructions: { same: 'Find the matching colours', pair: 'Match each colour to its name' },
  items: COLOURS.map(([n, c]) => ({ id: n.toLowerCase().replace(' ', '-'), label: n, same: swatch(c), a: swatch(c), b: text(n) })),
};

// Order the themes come round in (endless: it cycles).
export const THEMES = [
  pictureTheme('animals'), pictureTheme('food'), pictureTheme('transport'), shapes, pictureTheme('body'),
  flags, numbers, pictureTheme('nature'), colours, pictureTheme('music'), pictureTheme('sports'),
];
