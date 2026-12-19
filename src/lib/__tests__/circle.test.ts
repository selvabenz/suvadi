import { describe, expect, it } from 'vitest';
import { boxOverlapRatio, classifySelection, inkPath, isLoop, isUnderline, pointInPolygon, type Box, type Pt, type WordBox } from '../circle';

// A verse of two lines, five words each, every word 50 wide and 24 high with a
// 10 gap: line 1 at y 100, line 2 at y 140. The reference sits below at y 200.
const word = (index: number, col: number, row: number): WordBox => ({ index, boxes: [{ x: 20 + col * 60, y: 100 + row * 40, w: 50, h: 24 }] });
const WORDS: WordBox[] = Array.from({ length: 10 }, (_, i) => word(i, i % 5, Math.floor(i / 5)));
const REF: Box = { x: 120, y: 200, w: 80, h: 18 };

/** A closed loop round the rectangle, drawn as a stroke that ends where it began. */
function loop(x0: number, y0: number, x1: number, y1: number): Pt[] {
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: y0 + 1 }];
}

describe('geometry', () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];

  it('tells inside from outside', () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
  });

  it('measures how much of a box a polygon covers', () => {
    expect(boxOverlapRatio({ x: 2, y: 2, w: 4, h: 4 }, square)).toBe(1);
    expect(boxOverlapRatio({ x: 5, y: 0, w: 10, h: 10 }, square)).toBeCloseTo(0.5, 1);
    expect(boxOverlapRatio({ x: 20, y: 20, w: 4, h: 4 }, square)).toBe(0);
  });

  it('knows a loop from an open stroke, and an underline', () => {
    expect(isLoop(loop(0, 0, 100, 50))).toBe(true);
    const line = [{ x: 0, y: 0 }, { x: 60, y: 2 }, { x: 120, y: 1 }];
    expect(isLoop(line)).toBe(false);
    expect(isUnderline(line)).toBe(true);
    // a figure that crosses itself is a loop even when its end is far from its start
    expect(isLoop([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 100, y: 0 }, { x: 0, y: 100 }, { x: 200, y: 100 }])).toBe(true);
  });

  it('draws a path through the points', () => {
    expect(inkPath([])).toBe('');
    expect(inkPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 10 }])).toBe('M0 0Q10 0 15 5L20 10');
  });
});

describe('classifySelection', () => {
  it('takes a single circled word', () => {
    expect(classifySelection(WORDS, loop(75, 95, 135, 130), REF)).toEqual({ type: 'phrase', startIndex: 1, endIndex: 1 });
  });

  it('takes neighbouring words as a phrase', () => {
    expect(classifySelection(WORDS, loop(75, 95, 255, 130), REF)).toEqual({ type: 'phrase', startIndex: 1, endIndex: 3 });
  });

  it('joins words circled with a gap between them into one phrase', () => {
    // an hourglass: wide over word 0, pinched over word 1, wide over word 2
    const hourglass: Pt[] = [
      { x: 15, y: 95 }, { x: 75, y: 95 }, { x: 105, y: 111 }, { x: 135, y: 95 }, { x: 195, y: 95 },
      { x: 195, y: 130 }, { x: 135, y: 130 }, { x: 105, y: 113 }, { x: 75, y: 130 }, { x: 15, y: 130 }, { x: 15, y: 96 },
    ];
    expect(classifySelection(WORDS, hourglass, REF)).toEqual({ type: 'phrase', startIndex: 0, endIndex: 2 });
  });

  it('takes the whole verse when most of its words are inside', () => {
    expect(classifySelection(WORDS, loop(10, 90, 330, 175), REF)).toEqual({ type: 'verse', startIndex: 0, endIndex: 9 });
    // seven of ten words is enough
    expect(classifySelection([...WORDS.slice(0, 7), ...WORDS.slice(7).map((w) => ({ ...w, boxes: [{ ...w.boxes[0], y: 400 }] }))], loop(10, 90, 330, 175), REF).type).toBe('verse');
  });

  it('takes the whole verse when the reference is circled', () => {
    expect(classifySelection(WORDS, loop(110, 190, 210, 225), REF).type).toBe('verse');
  });

  it('does nothing for a loop round empty space', () => {
    expect(classifySelection(WORDS, loop(400, 400, 480, 460), REF)).toEqual({ type: 'none', startIndex: -1, endIndex: -1 });
  });

  it('closes an open stroke by joining its end to its start', () => {
    // three sides of a box round word 6, left open on the left by 90px: closing it still takes the word in
    const open: Pt[] = [{ x: 75, y: 135 }, { x: 135, y: 135 }, { x: 135, y: 215 }, { x: 75, y: 225 }];
    expect(isLoop(open)).toBe(false);
    expect(classifySelection(WORDS, open, null)).toEqual({ type: 'phrase', startIndex: 6, endIndex: 6 });
  });

  it('takes underlined words', () => {
    const under: Pt[] = [{ x: 82, y: 128 }, { x: 150, y: 130 }, { x: 188, y: 129 }];
    expect(classifySelection(WORDS, under, REF)).toEqual({ type: 'phrase', startIndex: 1, endIndex: 2 });
  });

  it('takes a wrapped word when either of its pieces is circled', () => {
    const wrapped: WordBox[] = [...WORDS.slice(0, 4), { index: 4, boxes: [{ x: 260, y: 100, w: 50, h: 24 }, { x: 20, y: 140, w: 30, h: 24 }] }, ...WORDS.slice(6)];
    // the loop is round the piece on the second line only
    expect(classifySelection(wrapped, loop(15, 135, 55, 170), REF)).toEqual({ type: 'phrase', startIndex: 4, endIndex: 4 });
  });

  it('forgives a loop that only partly covers a short word', () => {
    // covers the right 45% of word 0, missing its centre
    expect(classifySelection(WORDS, loop(47, 95, 72, 130), REF)).toEqual({ type: 'phrase', startIndex: 0, endIndex: 0 });
  });
});
