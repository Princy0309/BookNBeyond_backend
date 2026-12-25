import { describe, expect, it } from "vitest";
import {
    normalizeToMidnightUTC,
    rangesOverlap,
} from "../../../src/modules/availability/utils/date-overlap.util.js";

describe("date-overlap.util", () => {
    describe("normalizeToMidnightUTC", () => {
        it("strips the time-of-day down to midnight UTC", () => {
            const input = new Date("2026-12-30T14:37:22.000Z");
            const result = normalizeToMidnightUTC(input);
            expect(result.toISOString()).toBe("2026-12-30T00:00:00.000Z");
        });
    });

    describe("rangesOverlap", () => {
        it("detects a real overlap when ranges share a day", () => {
            const aStart = new Date("2026-12-28T00:00:00.000Z");
            const aEnd = new Date("2026-12-30T00:00:00.000Z");
            const bStart = new Date("2026-12-29T00:00:00.000Z");
            const bEnd = new Date("2026-12-31T00:00:00.000Z");
            expect(rangesOverlap(aStart, aEnd, bStart, bEnd)).toBe(true);
        });

        it("does not treat a checkout day as overlapping the next check-in day", () => {
            const aStart = new Date("2026-12-28T00:00:00.000Z");
            const aEnd = new Date("2026-12-30T00:00:00.000Z");
            const bStart = new Date("2026-12-30T00:00:00.000Z");
            const bEnd = new Date("2027-01-01T00:00:00.000Z");
            expect(rangesOverlap(aStart, aEnd, bStart, bEnd)).toBe(false);
        });

        it("ignores time-of-day noise when comparing the same calendar days", () => {
            const aStart = new Date("2026-12-28T14:00:00.000Z");
            const aEnd = new Date("2026-12-30T09:00:00.000Z");
            const bStart = new Date("2026-12-30T20:00:00.000Z");
            const bEnd = new Date("2027-01-01T06:00:00.000Z");
            expect(rangesOverlap(aStart, aEnd, bStart, bEnd)).toBe(false);
        });

        it("returns false for completely separate ranges", () => {
            const aStart = new Date("2026-12-28T00:00:00.000Z");
            const aEnd = new Date("2026-12-29T00:00:00.000Z");
            const bStart = new Date("2027-01-05T00:00:00.000Z");
            const bEnd = new Date("2027-01-06T00:00:00.000Z");
            expect(rangesOverlap(aStart, aEnd, bStart, bEnd)).toBe(false);
        });

        it("returns true when one range fully contains the other", () => {
            const aStart = new Date("2026-12-29T00:00:00.000Z");
            const aEnd = new Date("2026-12-30T00:00:00.000Z");
            const bStart = new Date("2026-12-28T00:00:00.000Z");
            const bEnd = new Date("2026-12-31T00:00:00.000Z");
            expect(rangesOverlap(aStart, aEnd, bStart, bEnd)).toBe(true);
        });
    });
});