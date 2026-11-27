import { describe, expect, it } from "vitest";

import { formatSuggestionCode, generateSuggestionCode, normalizeSuggestionCode } from "@/lib/suggestions/code";

describe("suggestion codes", () => {
  it("generates 8 unambiguous characters that normalize back to themselves", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateSuggestionCode();
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
      expect(normalizeSuggestionCode(code)).toBe(code);
    }
  });

  it("accepts lowercase, dashes and spaces", () => {
    expect(normalizeSuggestionCode(" k7qm-3wzp ")).toBe("K7QM3WZP");
    expect(normalizeSuggestionCode("K7QM 3WZP")).toBe("K7QM3WZP");
  });

  it("rejects wrong length and ambiguous characters", () => {
    expect(normalizeSuggestionCode("K7QM")).toBeNull();
    expect(normalizeSuggestionCode("K7QM-3WZ0")).toBeNull();
    expect(normalizeSuggestionCode("")).toBeNull();
  });

  it("formats with a dash", () => {
    expect(formatSuggestionCode("K7QM3WZP")).toBe("K7QM-3WZP");
  });
});
