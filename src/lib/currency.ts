export const PRICE_UNAVAILABLE_LABEL = 'Price unavailable';

export interface ParsePriceOptions {
  /** Allow zero (e.g. free delivery fee, empty cart subtotal, zero remaining budget). Default: false. */
  allowZero?: boolean;
  /** Allow negative values (e.g. over-budget remaining balance). Default: false. */
  allowNegative?: boolean;
}

export interface FormatInrOptions extends ParsePriceOptions {
  /** Text returned when value is missing, non-numeric, or violates bounds. */
  fallback?: string;
}

export interface PriceBandDisplay {
  symbols: string;
  label: string;
  valid: boolean;
}

export interface FeeBreakdown {
  deliveryFee: number;
  platformFee: number;
  taxes: number;
  exactMatch: boolean;
}

/**
 * Safely parses numeric or numeric-string INR prices.
 * Never coerces null, undefined, empty strings, NaN, or Infinity to 0.
 */
export function parseValidPrice(value: unknown, options: ParsePriceOptions = {}): number | null {
  const { allowZero = false, allowNegative = false } = options;
  if (value === null || value === undefined || typeof value === 'boolean') {
    return null;
  }

  let parsed: number;
  if (typeof value === 'number') {
    parsed = value;
  } else if (typeof value === 'string') {
    const cleaned = value.trim().replace(/[₹,\s]/g, '');
    if (!cleaned) {
      return null;
    }
    parsed = Number(cleaned);
  } else {
    return null;
  }

  if (!Number.isFinite(parsed)) {
    return null;
  }
  if (!allowNegative && parsed < 0) {
    return null;
  }
  if (!allowZero && parsed === 0) {
    return null;
  }
  return parsed;
}

const INR_INT_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const INR_DEC_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an INR value consistently using Indian numbering (e.g. ₹343, ₹1,500, ₹2,000.50).
 * Returns "Price unavailable" (or custom fallback) when the value is invalid or missing.
 */
export function formatInr(value: unknown, options: FormatInrOptions = {}): string {
  const { fallback = PRICE_UNAVAILABLE_LABEL, allowZero = false, allowNegative = false } = options;
  const numeric = parseValidPrice(value, { allowZero, allowNegative });
  if (numeric === null) {
    return fallback;
  }
  const roundedToPaise = Math.round(numeric * 100) / 100;
  const isWholeRupee = Number.isInteger(roundedToPaise);
  if (roundedToPaise < 0) {
    const formattedAbs = isWholeRupee
      ? INR_INT_FORMATTER.format(Math.abs(roundedToPaise))
      : INR_DEC_FORMATTER.format(Math.abs(roundedToPaise));
    return `-${formattedAbs}`;
  }
  return isWholeRupee
    ? INR_INT_FORMATTER.format(roundedToPaise)
    : INR_DEC_FORMATTER.format(roundedToPaise);
}

/**
 * Formats a verified dish price range (e.g. "₹128 – ₹540" or "₹240").
 * Returns null when either bound is missing or invalid so the UI never invents prices.
 */
export function formatPriceRange(minPrice: unknown, maxPrice: unknown): string | null {
  const minVal = parseValidPrice(minPrice);
  const maxVal = parseValidPrice(maxPrice);
  if (minVal === null && maxVal === null) {
    return null;
  }
  if (minVal !== null && maxVal === null) {
    return `From ${formatInr(minVal)}`;
  }
  if (minVal === null && maxVal !== null) {
    return `Up to ${formatInr(maxVal)}`;
  }
  const low = Math.min(minVal!, maxVal!);
  const high = Math.max(minVal!, maxVal!);
  if (low === high) {
    return formatInr(low);
  }
  return `${formatInr(low)} – ${formatInr(high)}`;
}

const PRICE_BAND_LABELS: Record<number, string> = {
  1: 'Budget',
  2: 'Moderate',
  3: 'Upscale',
  4: 'Fine dining',
};

/**
 * Maps numeric restaurant price_band (1–4) to clear symbols and human-readable tier label.
 */
export function formatPriceBand(band: unknown): PriceBandDisplay {
  const parsed = parseValidPrice(band);
  if (parsed === null || !Number.isInteger(parsed) || parsed < 1 || parsed > 4) {
    return {
      symbols: '—',
      label: PRICE_UNAVAILABLE_LABEL,
      valid: false,
    };
  }
  return {
    symbols: '₹'.repeat(parsed),
    label: PRICE_BAND_LABELS[parsed] ?? 'Moderate',
    valid: true,
  };
}

/**
 * Computes itemized fee breakdown matching server/domain/rules.ts computeCartTotals().
 * Sets exactMatch=false if server fees differ so UI never contradicts authoritative backend totals.
 */
export function computeFeeBreakdown(subtotal: unknown, serverFees: unknown): FeeBreakdown {
  const safeSubtotal = parseValidPrice(subtotal, { allowZero: true }) ?? 0;
  const safeFees = parseValidPrice(serverFees, { allowZero: true }) ?? 0;
  if (safeSubtotal <= 0) {
    return { deliveryFee: 0, platformFee: 0, taxes: 0, exactMatch: safeFees === 0 };
  }
  const deliveryFee = safeSubtotal >= 499 ? 0 : 29;
  const platformFee = 5;
  const taxes = Math.round(safeSubtotal * 0.05);
  return {
    deliveryFee,
    platformFee,
    taxes,
    exactMatch: deliveryFee + platformFee + taxes === Math.round(safeFees),
  };
}
