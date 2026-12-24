/** Ranges and step sizes for drink time, amount and strength (add, edit and custom drink). */
export const VOL_MIN = 10;
export const VOL_MAX = 2000;
export const ABV_MIN = 0.5;
/** Strongest absinthes and overproof rums are just under 80 %. */
export const ABV_MAX = 80;
export const TIME_STEP_MIN = 15;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** ±10 ml in shot territory, ±50 ml above. */
export function stepVolume(v: number, dir: 1 | -1): number {
  const step = v < 100 || (v === 100 && dir < 0) ? 10 : 50;
  return clamp(Math.round((v + dir * step) / 10) * 10, VOL_MIN, VOL_MAX);
}

export function stepAbv(v: number, dir: 1 | -1): number {
  return clamp(Math.round((v + dir * 0.5) * 10) / 10, ABV_MIN, ABV_MAX);
}
