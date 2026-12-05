/** Regla del local: todas las salsas van aparte y como máximo 2 por producto. */
export const MAX_SAUCES_PER_PRODUCT = 2;

export function getMaxSaucesForProduct(
  sauceMode: 'SINGLE' | 'MULTIPLE' | 'NONE' | undefined,
): number {
  if (sauceMode === 'MULTIPLE') return MAX_SAUCES_PER_PRODUCT;
  return 1;
}
