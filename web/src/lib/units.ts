/** Metric or US display of amounts, weight and height. Stored and calculated is always in ml, kg and cm. */
export type Units = 'metric' | 'us';

export const ML_PER_FL_OZ = 29.5735295625;
export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

let current: Units = 'metric';

export function units(): Units {
  return current;
}

/** Called by the store only, which also persists the choice. */
export function useUnits(u: Units): void {
  current = u;
}
