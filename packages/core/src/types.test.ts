import { describe, expect, it } from "vitest";
import { displayName } from "./types.js";

describe("displayName", () => {
  const bilingual = { en: "Longtan", "zh-TW": "龍潭" };

  it("uses the requested interface language before English", () => {
    expect(displayName(bilingual, "Line", "zh-Hant")).toBe("龍潭");
    expect(displayName(bilingual, "Line", "zh-Hans")).toBe("龍潭");
    expect(displayName(bilingual, "Line", "en")).toBe("Longtan");
  });

  it("matches language aliases and casing", () => {
    expect(displayName({ "zh-Hant": "龍潭", en: "Longtan" }, "Line", "zh-TW")).toBe("龍潭");
    expect(displayName({ "zh-tw": "龍潭", en: "Longtan" }, "Line", "zh-Hant")).toBe("龍潭");
    expect(displayName({ ja: "中央", en: "Central" }, "Line", "ja-JP")).toBe("中央");
  });

  it("prefers simplified Chinese when the interface asks for it", () => {
    const names = { "zh-TW": "龍潭", "zh-CN": "龙潭", en: "Longtan" };
    expect(displayName(names, "Line", "zh-Hans")).toBe("龙潭");
    expect(displayName(names, "Line", "zh-Hant")).toBe("龍潭");
  });

  it("falls back to English, then Chinese, then the first non-empty name", () => {
    expect(displayName(bilingual, "Line", "ja")).toBe("Longtan");
    expect(displayName({ "zh-TW": "龍潭" }, "Line", "ja")).toBe("龍潭");
    expect(displayName({ fr: "Longtan" }, "Line", "ja")).toBe("Longtan");
  });

  it("skips blank values and uses the fallback when nothing is named", () => {
    expect(displayName({ en: "  ", "zh-TW": "龍潭" }, "Line", "en")).toBe("龍潭");
    expect(displayName({ en: "   " }, "Line", "en")).toBe("Line");
    expect(displayName({}, "Line", "zh-Hant")).toBe("Line");
  });

  it("keeps the default order when no language is given", () => {
    expect(displayName(bilingual)).toBe("Longtan");
    expect(displayName({ "zh-TW": "龍潭" })).toBe("龍潭");
  });
});
