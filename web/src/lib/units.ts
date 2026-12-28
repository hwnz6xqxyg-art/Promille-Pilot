/** Metric or US display of amounts. Amounts are always stored and calculated in millilitres. */
export type Units = 'metric' | 'us';

export const ML_PER_FL_OZ = 29.5735295625;

let current: Units = 'metric';

export function units(): Units {
  return current;
}

/** Called by the store only, which also persists the choice. */
export function useUnits(u: Units): void {
  current = u;
}
