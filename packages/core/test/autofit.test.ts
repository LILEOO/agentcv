import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STYLE,
  solveAutoFit,
  type ResumeStyle,
} from '../src/index.js';

const baseStyle: ResumeStyle = { ...DEFAULT_STYLE };

describe('solveAutoFit', () => {
  it('returns the untouched style when the initial layout already fits', async () => {
    const result = await solveAutoFit(baseStyle, () => 280);

    expect(result.fitted).toBe(true);
    expect(result.targetPages).toBe(1);
    expect(result.targetHeightMm).toBe(297);
    expect(result.finalHeightMm).toBe(280);
    expect(result.overflowMm).toBe(0);
    expect(result.suggestedTrimLines).toBe(0);
    expect(result.appliedStyle).toEqual(baseStyle);
    expect(result.stepsTried).toBe(1);
    expect(baseStyle).toEqual(DEFAULT_STYLE);
  });

  it('reduces marginY before touching lower-priority stages', async () => {
    const calls: ResumeStyle[] = [];
    const measure = (style: ResumeStyle): number => {
      calls.push({ ...style });
      return (
        260 +
        (style.marginY - 8) * 18 +
        (style.sectionGap - 4) * 3 +
        (style.lineHeight - 1.32) * 20 +
        (style.fontSize - 11.5) * 4
      );
    };

    const result = await solveAutoFit(baseStyle, measure);

    expect(result.fitted).toBe(true);
    expect(result.appliedStyle.marginY).toBeGreaterThanOrEqual(8);
    expect(result.appliedStyle.marginY).toBeLessThan(12);
    expect(result.appliedStyle.sectionGap).toBe(10);
    expect(result.appliedStyle.lineHeight).toBe(1.55);
    expect(result.appliedStyle.fontSize).toBe(13.5);
    expect(calls.every((style) => style.sectionGap === 10)).toBe(true);
    expect(calls.every((style) => style.lineHeight === 1.55)).toBe(true);
    expect(calls.every((style) => style.fontSize === 13.5)).toBe(true);
    expect(result.stepsTried).toBe(calls.length);
  });

  it('uses marginY -> sectionGap -> lineHeight -> fontSize in exact priority order', async () => {
    const calls: ResumeStyle[] = [];
    const measure = (style: ResumeStyle): number => {
      calls.push({ ...style });
      return (
        220 +
        (style.marginY - 8) * 5 +
        (style.sectionGap - 4) * 5 +
        (style.lineHeight - 1.32) * 50 +
        (style.fontSize - 11.5) * 50
      );
    };

    const result = await solveAutoFit(baseStyle, measure);

    expect(result.fitted).toBe(true);
    expect(result.appliedStyle.marginY).toBe(8);
    expect(result.appliedStyle.sectionGap).toBe(4);
    expect(result.appliedStyle.lineHeight).toBe(1.32);
    expect(result.appliedStyle.fontSize).toBeLessThan(13.5);
    expect(result.appliedStyle.fontSize).toBeGreaterThanOrEqual(11.5);

    const firstSectionReduction = calls.find((style) => style.sectionGap < 10);
    expect(firstSectionReduction).toMatchObject({
      marginY: 8,
      lineHeight: 1.55,
      fontSize: 13.5,
    });

    const firstLineHeightReduction = calls.find((style) => style.lineHeight < 1.55);
    expect(firstLineHeightReduction).toMatchObject({
      marginY: 8,
      sectionGap: 4,
      fontSize: 13.5,
    });

    const firstFontSizeReduction = calls.find((style) => style.fontSize < 13.5);
    expect(firstFontSizeReduction).toMatchObject({
      marginY: 8,
      sectionGap: 4,
      lineHeight: 1.32,
    });
  });

  it('stops at all four floors for a 2.5-page overflow and reports trim guidance', async () => {
    const calls: ResumeStyle[] = [];
    const result = await solveAutoFit(baseStyle, async (style) => {
      calls.push({ ...style });
      return 742.5;
    });

    expect(result.fitted).toBe(false);
    expect(result.targetPages).toBe(1);
    expect(result.targetHeightMm).toBe(297);
    expect(result.finalHeightMm).toBe(742.5);
    expect(result.overflowMm).toBeCloseTo(445.5, 8);
    expect(result.suggestedTrimLines).toBe(Math.ceil(445.5 / 5.5));
    expect(result.appliedStyle).toMatchObject({
      marginY: 8,
      sectionGap: 4,
      lineHeight: 1.32,
      fontSize: 11.5,
    });
    expect(calls.length).toBeGreaterThan(0);
    for (const candidate of calls) {
      expect(candidate.marginY).toBeGreaterThanOrEqual(8);
      expect(candidate.sectionGap).toBeGreaterThanOrEqual(4);
      expect(candidate.lineHeight).toBeGreaterThanOrEqual(1.32);
      expect(candidate.fontSize).toBeGreaterThanOrEqual(11.5);
    }
  });

  it('supports targetPages overrides, style targetPages, and async measurements', async () => {
    const fromArgument = await solveAutoFit(
      baseStyle,
      async () => 560,
      2,
    );
    expect(fromArgument.fitted).toBe(true);
    expect(fromArgument.targetPages).toBe(2);
    expect(fromArgument.targetHeightMm).toBe(594);

    const fromStyle = await solveAutoFit(
      { ...baseStyle, targetPages: 2 },
      () => 560,
    );
    expect(fromStyle.fitted).toBe(true);
    expect(fromStyle.targetPages).toBe(2);
    expect(fromStyle.targetHeightMm).toBe(594);
  });

  it('clamps styles that start below a readability floor before measuring', async () => {
    const calls: ResumeStyle[] = [];
    const result = await solveAutoFit(
      { ...baseStyle, marginY: 5, lineHeight: 1.1, fontSize: 10 },
      (style) => {
        calls.push({ ...style });
        return 742.5;
      },
    );

    expect(result.fitted).toBe(false);
    expect(calls[0]).toMatchObject({
      marginY: 8,
      sectionGap: 10,
      lineHeight: 1.32,
      fontSize: 11.5,
    });
    expect(result.appliedStyle.marginY).toBe(8);
    expect(result.appliedStyle.lineHeight).toBe(1.32);
    expect(result.appliedStyle.fontSize).toBe(11.5);
  });
});
