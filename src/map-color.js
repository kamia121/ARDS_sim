import {MODEL_INFO} from './engine.js';
export const EXPANSION_THRESHOLD=MODEL_INFO.highStrainCutoff;
const GREEN = [0x25, 0x98, 0x80], YELLOW = [0xd9, 0xb8, 0x3f], RED = [0xcf, 0x60, 0x4e];
export const GREEN_END=1.2,YELLOW_AT=1.45;
export const OPEN_FILL_MIN=.35,SQUARE_MIN_OPEN=.2,RING_GAIN=.08,RING_MIN_OPEN=.15,EXTRA_AIR_RING_FRACTION=.1;
const RED_START=EXPANSION_THRESHOLD;

const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const hex = rgb => '#' + rgb.map(x => x.toString(16).padStart(2, '0')).join('');

// Illustrative display anchors only; not clinical thresholds.
/** palette: [green, yellow, red] as [r, g, b], so that the page theme can supply its own shades. */
export function expansionColor(ratio, [green, yellow, red] = [GREEN, YELLOW, RED]) {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio <= GREEN_END) return hex(green);
  if (ratio >= RED_START) return hex(red);
  if (ratio <= YELLOW_AT) return hex(mix(green, yellow, (ratio - GREEN_END) / (YELLOW_AT - GREEN_END)));
  return hex(mix(yellow, red, (ratio - YELLOW_AT) / (RED_START - YELLOW_AT)));
}
