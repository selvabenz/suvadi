import { describe, expect, it } from 'vitest';
import { btsMessage, btsUserId, plainReply, readerKey } from '../bts';

describe('BT Servant helpers', () => {
  it('puts the verse, the circled words and the question in one message', () => {
    const m = btsMessage({
      message: 'What does this mean?',
      verse: { ref: 'Titus 1:1', text: 'Paul, a servant of God', translation: 'ULT' },
      context: { selection: 'servant', words: ['δοῦλος (G1401): servant'] },
    });
    expect(m).toBe('Titus 1:1 (ULT): "Paul, a servant of God"\nThe words I am asking about: "servant"\nOriginal words: δοῦλος (G1401): servant\n\nWhat does this mean?');
  });

  it('turns Markdown into plain text', () => {
    expect(plainReply('## Title\n**Jesus** is *God*.\n\n---\n\n\nNext')).toBe('Title\nJesus is God.\n\nNext');
    expect(plainReply('2 * 3 = 6 - a - b')).toBe('2 * 3 = 6 - a - b');
  });

  it('keeps one history per reader and never trusts odd ids', () => {
    expect(btsUserId('0f8e2c1a-1234-4abc-9def-0123456789ab')).toBe('suvadi-0f8e2c1a-1234-4abc-9def-0123456789ab');
    expect(btsUserId('../admin')).toMatch(/^suvadi-anon-/);
    expect(btsUserId(undefined)).toMatch(/^suvadi-anon-/);
  });

  it("reads a reader's own key from the Authorization header", () => {
    expect(readerKey('Bearer bts_abc123DEF456')).toBe('bts_abc123DEF456');
    expect(readerKey(' bearer  bts_abc123DEF456 ')).toBe('bts_abc123DEF456');
    expect(readerKey(null)).toBe('');
    expect(readerKey('Bearer short')).toBe('');
    expect(readerKey('Bearer bts_abc 123\r\nX-Evil: 1')).toBe('');
    expect(readerKey('Basic dXNlcjpwYXNz')).toBe('');
  });
});
