// Circle to explain: the reader draws a loop round a word, a phrase or the
// whole verse. This file is the geometry, free of the DOM so it can be tested:
// which words a stroke takes in, and what that means. The gesture is in
// gestures.ts (draw) and the ink in VerseCard.

export interface Pt {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One word and where it sits on screen: more than one box when it is cut by a marker or wraps. */
export interface WordBox {
  index: number;
  boxes: Box[];
}

export interface Picked {
  type: 'none' | 'verse' | 'phrase';
  /** First and last word index of the phrase (the whole verse for 'verse'); -1 for 'none'. */
  startIndex: number;
  endIndex: number;
}

export const CLOSE_GAP_PX = 60;        // an end this near the start is a closed loop
export const INSIDE_OVERLAP = 0.4;     // a word this much inside the loop is taken, even if its centre is not
export const VERSE_SHARE = 0.7;        // this share of the verse's words inside means the whole verse
export const UNDERLINE_REACH_PX = 14;  // an underline takes words whose bottom is this near above it

/** Even-odd test: is the point inside the polygon (closed from its last point to its first)? */
export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The share (0..1) of the box that lies inside the polygon, sampled on a grid. */
export function boxOverlapRatio(box: Box, poly: Pt[], grid = 6): number {
  if (poly.length < 3 || box.w <= 0 || box.h <= 0) return 0;
  let hit = 0;
  for (let i = 0; i < grid; i++) {
    for (let j = 0; j < grid; j++) {
      if (pointInPolygon({ x: box.x + ((i + 0.5) * box.w) / grid, y: box.y + ((j + 0.5) * box.h) / grid }, poly)) hit++;
    }
  }
  return hit / (grid * grid);
}

function boxInside(box: Box, poly: Pt[]): boolean {
  return pointInPolygon({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, poly) || boxOverlapRatio(box, poly) >= INSIDE_OVERLAP;
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

/** A stroke is a loop when its end comes back near its start, or it crosses itself. */
export function isLoop(stroke: Pt[]): boolean {
  if (stroke.length < 3) return false;
  const a = stroke[0];
  const z = stroke[stroke.length - 1];
  if (Math.hypot(z.x - a.x, z.y - a.y) <= CLOSE_GAP_PX) return true;
  // thin the stroke so the crossing test stays cheap on a long one
  const step = Math.max(1, Math.floor(stroke.length / 80));
  const pts = stroke.filter((_, i) => i % step === 0 || i === stroke.length - 1);
  for (let i = 0; i + 1 < pts.length; i++) {
    for (let j = i + 2; j + 1 < pts.length; j++) {
      if (segmentsCross(pts[i], pts[i + 1], pts[j], pts[j + 1])) return true;
    }
  }
  return false;
}

/** An open stroke that runs sideways and stays flat: the reader underlined something. */
export function isUnderline(stroke: Pt[]): boolean {
  if (stroke.length < 2 || isLoop(stroke)) return false;
  const xs = stroke.map((p) => p.x);
  const ys = stroke.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  return w >= 24 && h <= Math.max(18, w * 0.25);
}

/** The stroke's height (y) above or below a given x, or null where the stroke does not reach. */
function strokeYAt(stroke: Pt[], x: number): number | null {
  for (let i = 0; i + 1 < stroke.length; i++) {
    const a = stroke[i];
    const b = stroke[i + 1];
    if ((a.x <= x && x <= b.x) || (b.x <= x && x <= a.x)) {
      return a.x === b.x ? Math.max(a.y, b.y) : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
    }
  }
  return null;
}

function underlined(box: Box, stroke: Pt[]): boolean {
  const y = strokeYAt(stroke, box.x + box.w / 2);
  if (y === null) return false;
  const below = y - (box.y + box.h); // how far the line runs under the word's bottom
  return below <= UNDERLINE_REACH_PX && below >= -box.h * 0.4;
}

/** The indices of the words a stroke takes in: enclosed by a loop, or sitting on an underline. */
export function wordsInside(words: WordBox[], stroke: Pt[]): number[] {
  const line = isUnderline(stroke);
  return words
    .filter((w) => w.boxes.some((b) => (line ? underlined(b, stroke) : boxInside(b, stroke))))
    .map((w) => w.index);
}

/**
 * What the reader circled. No words: nothing. Most of the verse, or its
 * reference: the verse. Otherwise the phrase from the first word taken to the
 * last, so words circled with a gap between them still make one phrase.
 */
export function classifySelection(words: WordBox[], stroke: Pt[], refBox?: Box | null): Picked {
  const none: Picked = { type: 'none', startIndex: -1, endIndex: -1 };
  if (stroke.length < 3 || !words.length) return none;
  const all: Picked = { type: 'verse', startIndex: words[0].index, endIndex: words[words.length - 1].index };
  const inside = wordsInside(words, stroke);
  const refInside = !!refBox && !isUnderline(stroke) && boxInside(refBox, stroke);
  if (!inside.length) return refInside ? all : none;
  if (refInside || inside.length / words.length >= VERSE_SHARE) return all;
  return { type: 'phrase', startIndex: Math.min(...inside), endIndex: Math.max(...inside) };
}

/** A smooth SVG path through the stroke's points (quadratic curves through the midpoints). */
export function inkPath(pts: Pt[]): string {
  if (!pts.length) return '';
  const r = (n: number) => Math.round(n * 10) / 10;
  let d = `M${r(pts[0].x)} ${r(pts[0].y)}`;
  if (pts.length === 1) return `${d}l0.1 0`;
  for (let i = 1; i + 1 < pts.length; i++) {
    const m = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
    d += `Q${r(pts[i].x)} ${r(pts[i].y)} ${r(m.x)} ${r(m.y)}`;
  }
  const z = pts[pts.length - 1];
  return `${d}L${r(z.x)} ${r(z.y)}`;
}
