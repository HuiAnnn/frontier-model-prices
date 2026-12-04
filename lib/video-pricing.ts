/** Numerator and denominator use the offer's original billing unit and output seconds. */
export interface VideoConversion {
  billedUnits: number;
  outputSeconds: number;
  formula: string;
  source: string;
}

export function videoPricePerSecond(offer: {
  price: number | null;
  unit: string;
  conversion?: VideoConversion;
}): number | null {
  if (offer.price === null || !Number.isFinite(offer.price) || offer.price < 0)
    return null;
  const conversion = offer.conversion;
  if (!conversion) return offer.unit === '秒' ? offer.price : null;
  if (
    !Number.isFinite(conversion.billedUnits) ||
    conversion.billedUnits <= 0 ||
    !Number.isFinite(conversion.outputSeconds) ||
    conversion.outputSeconds <= 0
  )
    return null;
  const price =
    (offer.price * conversion.billedUnits) / conversion.outputSeconds;
  return Number.isFinite(price) ? price : null;
}
