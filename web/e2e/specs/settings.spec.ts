/** Settings: navigation, the schema driven forms, and what they save. */
import { test, expect } from "../fixtures/frigate-test";
import { viewerProfile } from "../fixtures/mock-data/profile";
import { openSettings } from "../helpers/settings";
import { SETTINGS_PAGES } from "../../src/settings/pages";

const save = { name: "Save", exact: true } as const;

test.describe("settings", () => {
  // the likeliest bug in a schema driven form: loading it counts as an edit
  for (const camera of ["front_door", "backyard"]) {
    test(`no page is unsaved on load (${camera})`, async ({ frigateApp }) => {
      test.setTimeout(60_000);
      const { page } = frigateApp;
      await openSettings(frigateApp, `?page=globalDetect&camera=${camera}`);
      const problems: string[] = [];
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (const id of SETTINGS_PAGES) {
        await page.evaluate((url) => {
          history.pushState({}, "", url);
          dispatchEvent(new PopStateEvent("popstate", { state: {} }));
        }, `/settings?page=${id}&camera=${camera}`);
        const heading = page.locator(".settings-view__content h2").first();
        await heading.waitFor({ timeout: 1000 }).catch(() => {
          problems.push(`${id}: empty`);
        });
        await page.waitForTimeout(50);
        if (
          await page
            .getByText("You have unsaved changes", { exact: true })
            .count()
        ) {
          problems.push(`${id}: unsaved`);
        }
        const alerts = await page
          .locator(".settings-view__content [role=alert]")
          .allTextContents();
        if (alerts.length > 0) problems.push(`${id}: ${alerts.join(" | ")}`);
      }
      expect([...problems, ...errors]).toEqual([]);
    });
  }

  test("saves only the changed field and shows the new value", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openSettings(
      frigateApp,
      "?page=cameraDetect&camera=front_door",
    );
    const fps = page.getByLabel("Detect FPS");
    await expect(page.getByRole("button", save)).toBeDisabled();
    await fps.fill("7");
    await expect(
      page.getByText("You have unsaved changes", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", save).click();
    await expect(page.getByText("Restart Frigate to apply")).toBeVisible();
    await expect(
      page.getByText("You have unsaved changes", { exact: true }),
    ).toHaveCount(0);
    await expect(fps).toHaveValue("7");
    expect(saves).toEqual([
      {
        requires_restart: 1,
        update_topic: "config/cameras/front_door/detect",
        config_data: { cameras: { front_door: { detect: { fps: 7 } } } },
      },
    ]);
  });

  test("blocks saving an invalid value and undoes it", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await openSettings(frigateApp, "?page=cameraDetect&camera=front_door");
    const width = page.getByLabel("Detect width");
    const before = await width.inputValue();
    await width.fill("641");
    await expect(page.getByRole("alert")).toHaveText("Must be an even number.");
    await expect(page.getByRole("button", save)).toBeDisabled();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(width).toHaveValue(before);
  });

  test("keeps edits across pages and saves them together", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openSettings(
      frigateApp,
      "?page=cameraMotion&camera=front_door",
    );
    await page.getByRole("switch", { name: "Improve contrast" }).click();
    await expect(page.getByRole("button", { name: "Save All" })).toHaveCount(0);
    if (frigateApp.isMobile) {
      await page.getByRole("button", { name: "Back" }).click();
    }
    await page.getByRole("link", { name: "Snapshots" }).first().click();
    await page.getByRole("switch").first().click();
    await page.getByRole("button", { name: "Save All" }).click();
    await expect(page.getByText(/All 2 sections saved/)).toBeVisible();
    expect(saves.map((body) => body.update_topic)).toEqual([
      "config/cameras/front_door/motion",
      "config/cameras/front_door/snapshots",
    ]);
  });

  test("asks before leaving with unsaved edits", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await openSettings(frigateApp, "?page=globalMotion");
    await page.getByRole("switch", { name: "Improve contrast" }).click();
    const home = page.locator('a[href="/"]:visible').first();
    await home.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page).toHaveURL(/page=globalMotion/);
    await home.click();
    await dialog.getByRole("button", { name: "Discard" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("offers a reset only where there is something to reset", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, "?page=globalRecording", {
      config: { record: { expire_interval: 30 } },
    });
    await page.getByRole("button", { name: "Reset to Default" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reset to Default" })
      .click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].config_data).toEqual({ record: "" });
    await page.goto("/settings?page=globalMotion");
    await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Reset to Default" }),
    ).toHaveCount(0);
  });

  test("marks a value the running camera disagrees with", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const audio = { enabled: false, enabled_in_config: true };
    await openSettings(
      frigateApp,
      "?page=cameraAudioEvents&camera=front_door",
      { config: { cameras: { front_door: { audio } } } },
    );
    // the form edits the file, so the switch shows the saved value
    await expect(
      page.getByRole("switch", { name: "Enable audio detection" }),
    ).toBeChecked();
    await expect(
      page.getByText("Overridden (Live)", { exact: true }),
    ).toBeVisible();
  });

  test("viewers only see their own pages", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await frigateApp.installDefaults({ profile: viewerProfile() });
    await openSettings(frigateApp, "?page=globalDetect");
    if (frigateApp.isMobile) {
      await page.getByRole("button", { name: "Back" }).click();
    }
    const nav = page.getByRole("navigation", { name: "Settings" });
    await expect(nav.getByRole("link")).toHaveText([
      /UI settings/,
      /Notifications/,
    ]);
  });
});
