import { describe, expect, it } from "vitest";
import strings from "../../public/locales/en/views/settings.json";
import {
  pageNeedsCamera,
  resolvePage,
  SETTINGS_GROUPS,
  SETTINGS_PAGES,
  sectionForPage,
} from "@/settings/pages";
import { sectionConfigs } from "@/settings/sections";

const menu: Record<string, string> = strings.menu;

describe("settings pages", () => {
  // i18n:check cannot see these keys, they are built at runtime
  it("has an English label for every page and group", () => {
    const keys = [...SETTINGS_PAGES, ...SETTINGS_GROUPS.map((g) => g.label)];
    expect(keys.filter((key) => !menu[key])).toEqual([]);
  });

  it("maps form pages onto configured sections", () => {
    for (const page of SETTINGS_PAGES) {
      const target = sectionForPage(page);
      if (target) expect(sectionConfigs).toHaveProperty(target.section);
    }
    expect(sectionForPage("cameraMqttConfig")).toEqual({
      section: "mqtt",
      level: "camera",
    });
  });

  it("knows which pages need a camera", () => {
    expect(pageNeedsCamera("cameraDetect")).toBe(true);
    expect(pageNeedsCamera("masksAndZones")).toBe(true);
    expect(pageNeedsCamera("globalDetect")).toBe(false);
  });

  it("keeps viewers on the pages they may open", () => {
    expect(resolvePage("users", false)).toBe("uiSettings");
    expect(resolvePage("notifications", false)).toBe("notifications");
    expect(resolvePage("users", true)).toBe("users");
    expect(resolvePage("nope", true)).toBe("uiSettings");
  });
});
