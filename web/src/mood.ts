/**
 * Where the evening stands right now, derived from drinks + profile: the co-pilot's
 * mood, the live level, and the forecasts. Pure functions, no DOM (see test/mood.test.mjs).
 */
import {
  applicableLimit,
  forecastThresholds,
  FORECAST_THRESHOLDS,
  simulate,
  type Drink,
  type Profile,
  type ThresholdForecast,
} from './engine';
import { sampleAt } from './lib/curve';

/**
 * ready     no drinks logged
 * climbing  under the limit, level still rising
 * cruising  under the limit, level falling
 * grounded  over the limit now, or the curve will still cross it
 * landed    drinks logged, back at 0.0 with nothing left to come
 */
export type Mood = 'ready' | 'climbing' | 'cruising' | 'grounded' | 'landed';

export interface Status {
  mood: Mood;
  bac: number;
  limit: number;
  /** Over the limit at this moment (grounded can also mean "will be"). */
  over: boolean;
  /** The highest point still ahead, null when the level only falls from here. */
  peakAhead: { t: number; bac: number } | null;
  /** One entry per FORECAST_THRESHOLDS; empty without drinks. */
  forecasts: ThresholdForecast[];
  limitForecast: ThresholdForecast | null;
  soberForecast: ThresholdForecast | null;
}

/** Smaller rises than this are display noise, not a climb. */
const RISE = 0.002;
const EPS = 1e-6;

export function assess(drinks: Drink[], profile: Profile, now: number): Status {
  const limit = applicableLimit(profile);
  if (drinks.length === 0) {
    return {
      mood: 'ready', bac: 0, limit, over: false, peakAhead: null,
      forecasts: [], limitForecast: null, soberForecast: null,
    };
  }
  const { points } = simulate(drinks, profile);
  const bac = sampleAt(points, now);
  let peakAhead: Status['peakAhead'] = null;
  for (const p of points) {
    if (p.t > now && p.bac > (peakAhead ? peakAhead.bac : bac + RISE)) peakAhead = p;
  }
  const forecasts = forecastThresholds(drinks, profile, FORECAST_THRESHOLDS, now);
  const find = (l: number) => forecasts.find((f) => Math.abs(f.limit - l) < EPS) ?? null;
  const limitForecast = find(limit);
  const soberForecast = find(0);

  let mood: Mood;
  if (soberForecast?.alreadyBelow) mood = 'landed';
  else if (!limitForecast?.alreadyBelow) mood = 'grounded';
  else mood = peakAhead ? 'climbing' : 'cruising';
  return { mood, bac, limit, over: bac > limit + EPS, peakAhead, forecasts, limitForecast, soberForecast };
}

/** Alcoholic drinks taken since the last glass of water (or since the start). */
export function drinksSinceWater(
  drinks: Array<{ timestamp: number }>,
  waters: Array<{ timestamp: number }>,
): number {
  const lastWater = Math.max(-Infinity, ...waters.map((w) => w.timestamp));
  return drinks.filter((d) => d.timestamp > lastWater).length;
}

/** Suggest water after two drinks without any. The store ends a dismissal with the next logged drink. */
export function waterNudgeDue(
  drinks: Array<{ timestamp: number }>,
  waters: Array<{ timestamp: number }>,
  dismissed: boolean,
): boolean {
  return !dismissed && drinksSinceWater(drinks, waters) >= 2;
}
