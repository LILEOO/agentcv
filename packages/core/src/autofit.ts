import type { AutoFitResult, ResumeStyle } from './types.js';
export type { AutoFitResult } from './types.js';

type AutoFitKey = 'marginY' | 'sectionGap' | 'lineHeight' | 'fontSize';

interface AutoFitStage {
  key: AutoFitKey;
  floor: number;
  step: number;
}

const A4_HEIGHT_MM = 297;
const TRIM_LINE_HEIGHT_MM = 5.5;
const EPSILON = 1e-9;

const AUTO_FIT_STAGES: AutoFitStage[] = [
  { key: 'marginY', floor: 8, step: 0.5 },
  { key: 'sectionGap', floor: 4, step: 0.5 },
  { key: 'lineHeight', floor: 1.32, step: 0.01 },
  { key: 'fontSize', floor: 11.5, step: 0.1 },
];

function quantizeDown(value: number, floor: number, step: number): number {
  const units = Math.floor((value - floor) / step + EPSILON);
  return Number((floor + Math.max(0, units) * step).toFixed(6));
}

function withCandidateValue(
  style: ResumeStyle,
  key: AutoFitKey,
  value: number,
): ResumeStyle {
  const candidate: ResumeStyle = { ...style };
  candidate[key] = value;
  return candidate;
}

export async function solveAutoFit(
  style: ResumeStyle,
  measureHeightMm: (candidate: ResumeStyle) => Promise<number> | number,
  targetPages?: number,
): Promise<AutoFitResult> {
  const requestedPages = targetPages ?? style.targetPages ?? 1;
  const resolvedPages =
    Number.isFinite(requestedPages) && requestedPages > 0
      ? Math.max(1, requestedPages)
      : 1;
  const targetHeightMm = resolvedPages * A4_HEIGHT_MM;
  const appliedStyle: ResumeStyle = { ...style };

  for (const stage of AUTO_FIT_STAGES) {
    if (appliedStyle[stage.key] < stage.floor) {
      appliedStyle[stage.key] = stage.floor;
    }
  }

  let stepsTried = 0;
  const evaluate = async (candidate: ResumeStyle): Promise<number> => {
    stepsTried += 1;
    return measureHeightMm({ ...candidate });
  };

  let finalHeightMm = await evaluate(appliedStyle);
  if (finalHeightMm <= targetHeightMm + EPSILON) {
    return {
      fitted: true,
      targetPages: resolvedPages,
      targetHeightMm,
      finalHeightMm,
      overflowMm: 0,
      suggestedTrimLines: 0,
      appliedStyle: { ...appliedStyle },
      stepsTried,
    };
  }

  for (const stage of AUTO_FIT_STAGES) {
    const currentValue = appliedStyle[stage.key];
    if (currentValue <= stage.floor + EPSILON) {
      continue;
    }

    const floorCandidate = withCandidateValue(appliedStyle, stage.key, stage.floor);
    const floorHeight = await evaluate(floorCandidate);

    if (floorHeight <= targetHeightMm + EPSILON) {
      let fittingValue = stage.floor;
      let fittingHeight = floorHeight;
      let failingValue = currentValue;

      while (failingValue - fittingValue > stage.step + EPSILON) {
        const midpoint = quantizeDown(
          (fittingValue + failingValue) / 2,
          stage.floor,
          stage.step,
        );
        if (
          midpoint <= fittingValue + EPSILON ||
          midpoint >= failingValue - EPSILON
        ) {
          break;
        }

        const candidate = withCandidateValue(appliedStyle, stage.key, midpoint);
        const candidateHeight = await evaluate(candidate);
        if (candidateHeight <= targetHeightMm + EPSILON) {
          fittingValue = midpoint;
          fittingHeight = candidateHeight;
        } else {
          failingValue = midpoint;
        }
      }

      appliedStyle[stage.key] = fittingValue;
      finalHeightMm = fittingHeight;
      return {
        fitted: true,
        targetPages: resolvedPages,
        targetHeightMm,
        finalHeightMm,
        overflowMm: 0,
        suggestedTrimLines: 0,
        appliedStyle: { ...appliedStyle },
        stepsTried,
      };
    }

    appliedStyle[stage.key] = stage.floor;
    finalHeightMm = floorHeight;
  }

  const overflowMm = Math.max(0, finalHeightMm - targetHeightMm);
  return {
    fitted: false,
    targetPages: resolvedPages,
    targetHeightMm,
    finalHeightMm,
    overflowMm,
    suggestedTrimLines: Math.max(
      1,
      Math.ceil(overflowMm / TRIM_LINE_HEIGHT_MM),
    ),
    appliedStyle: { ...appliedStyle },
    stepsTried,
  };
}
