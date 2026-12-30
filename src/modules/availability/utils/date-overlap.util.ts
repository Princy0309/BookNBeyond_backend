export function normalizeToMidnightUTC(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function rangesOverlap(
    aStart: Date,
    aEnd: Date,
    bStart: Date,
    bEnd: Date
): boolean {
    const normalizedAStart = normalizeToMidnightUTC(aStart);
    const normalizedAEnd = normalizeToMidnightUTC(aEnd);
    const normalizedBStart = normalizeToMidnightUTC(bStart);
    const normalizedBEnd = normalizeToMidnightUTC(bEnd);

    return normalizedAStart < normalizedBEnd && normalizedAEnd > normalizedBStart;
}

// Compares exact timestamps with no day-level normalization, for bookings where
// the time-of-day matters (e.g. two cab trips on the same calendar day).
export function preciseRangesOverlap(
    aStart: Date,
    aEnd: Date,
    bStart: Date,
    bEnd: Date
): boolean {
    return aStart < bEnd && aEnd > bStart;
}