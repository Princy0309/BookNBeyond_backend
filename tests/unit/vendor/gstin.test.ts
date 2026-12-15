import { describe, expect, it } from "vitest";
import { isValidGstin } from "../../../src/modules/vendor/utils/gstin.util.js";

describe("isValidGstin", () => {
  it("accepts a correctly formatted GSTIN with a valid check digit", () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true);
  });

  it("rejects a GSTIN with a tampered check digit", () => {
    expect(isValidGstin("27AAPFU0939F1ZA")).toBe(false);
  });

  it("rejects a GSTIN of the wrong length", () => {
    expect(isValidGstin("27AAPFU0939F1Z")).toBe(false);
  });

  it("accepts lowercase input by normalizing it first", () => {
    expect(isValidGstin("27aapfu0939f1zv")).toBe(true);
  });

  it("accepts input with leading/trailing whitespace", () => {
    expect(isValidGstin("  27AAPFU0939F1ZV  ")).toBe(true);
  });
});