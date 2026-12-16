import { describe, expect, it } from "vitest";
import { KENYA_LETTER_STARTERS, LETTER_STARTER_CATEGORIES } from "./kenya-letter-templates";
import { bodyToHtml, isHtmlBody } from "./rich-text";

describe("Kenyan letter starters", () => {
  it("includes an offer letter and school letters", () => {
    const ids = KENYA_LETTER_STARTERS.map((s) => s.id);
    expect(ids).toContain("ke-offer-letter");
    expect(
      KENYA_LETTER_STARTERS.filter((s) => s.category === "School").length,
    ).toBeGreaterThanOrEqual(3);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has letters in every category", () => {
    for (const category of LETTER_STARTER_CATEGORIES) {
      expect(KENYA_LETTER_STARTERS.some((s) => s.category === category)).toBe(true);
    }
  });

  it.each(KENYA_LETTER_STARTERS.map((s) => [s.id, s] as const))(
    "%s is rich text that survives the editor's sanitiser unchanged",
    (_id, starter) => {
      expect(isHtmlBody(starter.body)).toBe(true);
      expect(bodyToHtml(starter.body)).toBe(starter.body);
      expect(starter.subject).not.toMatch(/^re:/i);
    },
  );
});
