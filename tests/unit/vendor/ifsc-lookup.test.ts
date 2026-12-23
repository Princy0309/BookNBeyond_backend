import { describe, expect, it } from "vitest";
import { lookupIfscBank } from "../../../src/modules/vendor/services/ifsc-lookup.service.js";

describe("lookupIfscBank", () => {
    it("resolves a real IFSC code to its real bank name", async () => {
        const result = await lookupIfscBank("HDFC0000001");
        expect(result.status).toBe("FOUND");
        if (result.status === "FOUND") {
            expect(result.bankName).toBe("HDFC Bank");
        }
    });

    it("returns NOT_FOUND for a well-formed but non-existent IFSC code", async () => {
        const result = await lookupIfscBank("ZZZZ0999999");
        expect(result.status).toBe("NOT_FOUND");
    });
});