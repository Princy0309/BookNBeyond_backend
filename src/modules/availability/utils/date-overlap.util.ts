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