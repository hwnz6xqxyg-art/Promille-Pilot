/**
 * Operator details required before a store release (imprint / privacy text).
 * Deliberately empty: they must come from the operator, never be made up.
 * `npm run check:release` fails while any of them is null.
 */
export const LEGAL: {
  operatorName: string | null;
  address: string | null;
  email: string | null;
} = {
  operatorName: null,
  address: null,
  email: null,
};
