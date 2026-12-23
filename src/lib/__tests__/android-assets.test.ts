import { describe, expect, it } from 'vitest';
import { planAssets } from '../../../tools/android-assets';

const ALL = [
  { id: 'ta-irv', lang: 'ta' },
  { id: 'hi-irv', lang: 'hi' },
  { id: 'ml-irv', lang: 'ml' },
  { id: 'en-ult', lang: 'en' },
];
const HELPS = ['hi', 'ml', 'ta'];

describe('planAssets (the Bibles inside the Android app)', () => {
  it('keeps the listed translations in the website order and drops the rest', () => {
    const plan = planAssets(ALL, ['en-ult', 'ta-irv'], HELPS, 'ta-irv');
    expect(plan.keep.map((x) => x.id)).toEqual(['ta-irv', 'en-ult']);
    expect(plan.drop).toEqual(['hi-irv', 'ml-irv', 'helps/hi', 'helps/ml']);
  });

  it('brings a language’s study helps along when its Bible is added', () => {
    const plan = planAssets(ALL, ['ta-irv', 'en-ult', 'hi-irv'], HELPS, 'ta-irv');
    expect(plan.keep.map((x) => x.id)).toEqual(['ta-irv', 'hi-irv', 'en-ult']);
    expect(plan.drop).toEqual(['ml-irv', 'helps/ml']);
  });

  it('never drops a shared folder that only looks like a language (ta = Translation Academy)', () => {
    expect(planAssets(ALL, ['ta-irv'], HELPS, 'ta-irv').drop).not.toContain('ta');
  });

  it('refuses an id the website does not have', () => {
    expect(() => planAssets(ALL, ['ta-irv', 'te-irv'], HELPS, 'ta-irv')).toThrow(/te-irv/);
  });

  it('refuses a list without the default translation', () => {
    expect(() => planAssets(ALL, ['en-ult'], HELPS, 'ta-irv')).toThrow(/default/);
  });
});
