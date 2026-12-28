/** Ranges and step sizes for drink time, amount and strength (add, edit and custom drink). */
import { ML_PER_FL_OZ, units } from './units';

export const VOL_MIN = 10;
export const VOL_MAX = 2000;
export const ABV_MIN = 0.5;
/** Strongest absinthes and overproof rums are just under 80 %. */
export const ABV_MAX = 80;
export const TIME_STEP_MIN = 15;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * ±10 ml in shot territory, ±50 ml above; US: to the next half ounce, whole ounces
 * from 4 fl oz on. Returns `v` unchanged at the end of the range.
 */
export function stepVolume(v: number, dir: 1 | -1): number {
  if (units() === 'us') {
    const oz = Math.round((v / ML_PER_FL_OZ) * 10) / 10; // as shown, so every tap changes the label
    const step = oz < 4 || (oz === 4 && dir < 0) ? 0.5 : 1;
    const next = dir > 0 ? (Math.floor(oz / step) + 1) * step : (Math.ceil(oz / step) - 1) * step;
    const ml = Math.round(next * ML_PER_FL_OZ * 10) / 10;
    return ml < VOL_MIN || ml > VOL_MAX ? v : ml;
  }
  const step = v < 100 || (v === 100 && dir < 0) ? 10 : 50;
  return clamp(Math.round((v + dir * step) / 10) * 10, VOL_MIN, VOL_MAX);
}

export function stepAbv(v: number, dir: 1 | -1): number {
  return clamp(Math.round((v + dir * 0.5) * 10) / 10, ABV_MIN, ABV_MAX);
}
