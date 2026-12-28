/** Settings: the hand-built pages, and exactly what they send. */
import type { Page } from "@playwright/test";
import { test, expect, type FrigateApp } from "../fixtures/frigate-test";
import { openSettings, recordRequests } from "../helpers/settings";

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const save = (page: Page) => button(page, "Save");
const dialog = (page: Page) => page.getByRole("dialog");

const SQUARE = "0.1,0.1,0.5,0.1,0.5,0.5,0.1,0.5";

/** Answers the users API and records what is sent to it. */
async function mockUsers(page: Page, users: object[]) {
  await page.route("**/api/users**", (route) =>
    route.fulfill({
      json: route.request().method() === "GET" ? users : { success: true },
    }),
  );
  return recordRequests(
    page,
    (request) =>
      request.url().includes("/api/users") && request.method() !== "GET",
  );
}

// ---------------------------------------------------------------------------
test.describe("users and roles", () => {
  const USERS = [
    { username: "admin", role: "admin" },
    { username: "sam", role: "porch" },
  ];

  test("users are created, given a role and deleted", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const calls = await mockUsers(page, USERS);
    await openSettings(frigateApp, "?page=users");

    await expect(button(page, "Change user role")).toHaveCount(1);
    await expect(button(page, "Delete user")).toHaveCount(1);

    await button(page, "Change user role").click();
    await dialog(page).getByLabel("Role").selectOption("viewer");
    await save(dialog(page) as never).click();
    await expect(dialog(page)).toBeHidden();

    await button(page, "Delete user").click();
    await button(dialog(page) as never, "Delete").click();
    await expect(dialog(page)).toBeHidden();

    expect(calls).toEqual([
      { method: "PUT", path: "users/sam/role", body: { role: "viewer" } },
      { method: "DELETE", path: "users/sam", body: null },
    ]);
  });

  test("a new role needs a valid name and a camera", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, "?page=roles");
    await button(page, "Add Role").click();
    await dialog(page).getByRole("textbox").fill("front porch");
    await save(dialog(page) as never).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole("alert").last()).toBeVisible();
    expect(saves).toEqual([]);

    await dialog(page).getByRole("textbox").fill("porch");
    await dialog(page).getByRole("switch", { name: "Front Door" }).click();
    await save(dialog(page) as never).click();
    await expect(dialog(page)).toBeHidden();
    expect(saves).toEqual([
      {
        requires_restart: 0,
        update_topic: "config/auth",
        config_data: { auth: { roles: { porch: ["front_door"] } } },
      },
    ]);
  });

  test("users move to viewer before their role is deleted", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const calls = await mockUsers(page, USERS);
    const order: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "PUT") {
        order.push(new URL(request.url()).pathname);
      }
    });
    const saves = await openSettings(frigateApp, "?page=roles", {
      config: { auth: { roles: { porch: ["front_door"] } } } as never,
    });
    await button(page, "Delete Role").click();
    await button(dialog(page) as never, "Delete").click();
    await expect(dialog(page)).toBeHidden();
    expect(calls).toEqual([
      { method: "PUT", path: "users/sam/role", body: { role: "viewer" } },
    ]);
    expect(saves[0].config_data).toEqual({ auth: { roles: { porch: "" } } });
    expect(order).toEqual(["/api/users/sam/role", "/api/config/set"]);
  });
});

// ---------------------------------------------------------------------------
test.describe("profiles", () => {
  test("a profile is added with an id made from its name", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, "?page=profiles");
    await page.getByRole("switch", { name: "Enable Profiles" }).click();
    await button(page, "Add Profile").click();
    await dialog(page).getByRole("textbox").first().fill("Night Watch");
    await button(dialog(page) as never, "Add").click();
    await expect(dialog(page)).toBeHidden();
    expect(saves).toEqual([
      {
        requires_restart: 0,
        config_data: {
          profiles: { night_watch: { friendly_name: "Night Watch" } },
        },
      },
    ]);
  });

  test("deleting the active profile turns it off and drops its overrides", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await page.route("**/api/profiles**", (route) =>
      route.fulfill({
        json: {
          profiles: [{ name: "night", friendly_name: "Night" }],
          active_profile: "night",
          last_activated: {},
        },
      }),
    );
    await page.route("**/set/profile", (route) =>
      route.fulfill({ json: { success: true } }),
    );
    const calls = recordRequests(page, (request) =>
      request.url().includes("/set/profile"),
    );
    const saves = await openSettings(frigateApp, "?page=profiles", {
      config: {
        profiles: { night: { friendly_name: "Night" } },
        cameras: {
          front_door: { profiles: { night: { detect: { enabled: true } } } },
        },
      } as never,
    });
    await expect(page.getByText("Object Detection").last()).toBeVisible();
    await button(page, "Delete Profile").click();
    await button(dialog(page) as never, "Delete").click();
    await expect(dialog(page)).toBeHidden();
    expect(calls.map(({ body }) => body)).toEqual([{ value: "none" }]);
    expect(saves[0].config_data).toEqual({
      profiles: { night: "" },
      cameras: { front_door: { profiles: { night: "" } } },
    });
  });
});

// ---------------------------------------------------------------------------
test.describe("camera management", () => {
  const PAGE = "?page=cameraManagement";
  const stateOf = (page: Page, camera: string) =>
    page.getByRole("combobox", { name: new RegExp(`: ${camera}$`, "i") });

  test("switching off is live, disabling is written to the file", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, PAGE);
    await stateOf(page, "backyard").selectOption("off");
    await expect
      .poll(() => frigateApp.ws.sent)
      .toContainEqual({ topic: "backyard/enabled/set", payload: "OFF" });
    expect(saves).toEqual([]);

    await stateOf(page, "backyard").selectOption("disabled");
    await expect
      .poll(() => saves)
      .toEqual([
        {
          requires_restart: 0,
          config_data: { cameras: { backyard: { enabled: false } } },
        },
      ]);
  });

  test("only changed details are saved", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, PAGE);
    await button(page, "Edit camera details").first().click();
    await dialog(page).getByRole("textbox").nth(1).fill("not a url");
    await save(dialog(page) as never).click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole("textbox").nth(1).fill("http://10.0.0.5");
    await dialog(page).getByRole("switch").last().click();
    await save(dialog(page) as never).click();
    await expect(dialog(page)).toBeHidden();
    expect(saves).toEqual([
      {
        requires_restart: 0,
        config_data: {
          cameras: {
            front_door: {
              webui_url: "http://10.0.0.5",
              ui: { review: false },
            },
          },
        },
      },
    ]);
  });

  test("the order can be changed with the keyboard", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, PAGE);
    await button(page, /reorder/i)
      .first()
      .press("ArrowDown");
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].config_data).toEqual({
      cameras: {
        backyard: { ui: { order: 0 } },
        front_door: { ui: { order: 10 } },
        garage: { ui: { order: 20 } },
      },
    });
  });

  test("deleting asks twice and can take the exports along", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await page.route("**/api/cameras/**", (route) =>
      route.fulfill({ json: { success: true } }),
    );
    const calls = recordRequests(
      page,
      (request) => request.method() === "DELETE",
    );
    await openSettings(frigateApp, PAGE);
    await button(page, "Delete Camera").click();
    await dialog(page).getByRole("combobox").selectOption("garage");
    await button(dialog(page) as never, "Delete").click();
    expect(calls).toEqual([]);
    await dialog(page).getByRole("switch").click();
    await dialog(page).getByRole("button").last().click();
    await expect(dialog(page)).toBeHidden();
    expect(calls.map(({ path }) => path)).toEqual([
      "cameras/garage?delete_exports=true",
    ]);
  });

  test("a clone to a new camera is one request with the real urls", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, PAGE, {
      rawPaths: {
        cameras: {
          front_door: {
            ffmpeg: {
              inputs: [
                { path: "rtsp://me:secret@10.0.0.5/main", roles: ["detect"] },
              ],
            },
          },
        },
        go2rtc: { streams: {} },
      },
    });
    await button(page, /clone/i).click();
    await dialog(page).getByRole("combobox").selectOption("front_door");
    await dialog(page).getByRole("textbox").fill("Side Gate");
    await dialog(page).getByRole("button").last().click();
    await expect(dialog(page)).toBeHidden();
    expect(saves).toHaveLength(1);
    const created = (
      saves[0].config_data.cameras as Record<
        string,
        { friendly_name: string; ffmpeg: { inputs: { path: string }[] } }
      >
    ).side_gate;
    expect(created.friendly_name).toBe("Side Gate");
    expect(created.ffmpeg.inputs[0].path).toBe(
      "rtsp://me:secret@10.0.0.5/main",
    );
  });

  test("settings are cloned to existing cameras", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await openSettings(frigateApp, PAGE, {
      prepare: (config) => {
        config.cameras.front_door.motion.threshold = 44;
      },
    });
    await button(page, /clone/i).click();
    await dialog(page).getByRole("combobox").selectOption("front_door");
    await dialog(page).getByRole("radio").last().check();
    await dialog(page).getByRole("checkbox", { name: "garage" }).check();
    // nothing is overwritten on an existing camera without being chosen
    await expect(dialog(page).getByRole("button").last()).toBeDisabled();
    await dialog(page)
      .getByRole("checkbox", { name: "Motion detection" })
      .check();
    await dialog(page).getByRole("button").last().click();
    await expect(dialog(page)).toBeHidden();
    expect(
      saves.filter((body) => JSON.stringify(body).includes("threshold")),
    ).toEqual([
      expect.objectContaining({
        config_data: { cameras: { garage: { motion: { threshold: 44 } } } },
      }),
    ]);
    for (const body of saves) {
      expect(Object.keys(body.config_data.cameras as object)).toEqual([
        "garage",
      ]);
    }
  });
});

// ---------------------------------------------------------------------------
test("motion tuning applies live, and undo puts the camera back", async ({
  frigateApp,
}) => {
  const { page } = frigateApp;
  const saves = await openSettings(
    frigateApp,
    "?page=motionTuner&camera=front_door",
  );
  const slider = page.getByRole("slider", { name: /threshold/i });
  await slider.fill("45");
  await button(page, "Undo").click();
  await expect(slider).toHaveValue("30");
  const sent = () =>
    frigateApp.ws.sent
      .filter(({ topic }) => topic.startsWith("front_door/motion"))
      .map(({ payload }) => payload);
  await expect.poll(sent).toEqual([45, 30]);

  await slider.fill("50");
  await save(page).click();
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0]).toMatchObject({
    update_topic: "config/cameras/front_door/motion",
    config_data: { cameras: { front_door: { motion: { threshold: 50 } } } },
  });
});

test("media sync sends the chosen kinds and shows the running job", async ({
  frigateApp,
}) => {
  const { page } = frigateApp;
  await page.route("**/api/media/sync", (route) =>
    route.fulfill({ json: { success: true } }),
  );
  await page.route("**/api/media/sync/current", (route) =>
    route.fulfill({
      json: {
        job: {
          status: "success",
          dry_run: true,
          start_time: 1_700_000_000,
          results: {
            exports: {
              files_checked: 12,
              orphans_found: 3,
              orphans_deleted: 0,
              bytes_reclaimed: 5 * 1024 ** 2,
            },
          },
        },
      },
    }),
  );
  const calls = recordRequests(page, (request) => request.method() === "POST");
  await openSettings(frigateApp, "?page=mediaSync");
  await expect(page.getByRole("status").first()).toContainText("Completed");
  await expect(page.getByText("12", { exact: true })).toBeVisible();
  await page.getByRole("switch", { name: "All media" }).click();
  await page.getByRole("switch", { name: "Exports" }).click();
  await button(page, "Start Sync").click();
  await expect
    .poll(() => calls)
    .toEqual([
      {
        method: "POST",
        path: "media/sync",
        body: {
          dry_run: true,
          media_types: ["event_snapshots", "exports"],
          force: false,
          verbose: false,
        },
      },
    ]);
});

test("the region grid is cleared after a question", async ({ frigateApp }) => {
  const { page } = frigateApp;
  await page.route("**/region_grid", (route) =>
    route.fulfill({ json: { success: true } }),
  );
  const calls = recordRequests(
    page,
    (request) => request.method() === "DELETE",
  );
  await openSettings(frigateApp, "?page=regionGrid&camera=garage");
  await button(page, /clear/i).click();
  await button(dialog(page) as never, /clear/i).click();
  await expect(dialog(page)).toBeHidden();
  expect(calls.map(({ path }) => path)).toEqual(["garage/region_grid"]);
});

// ---------------------------------------------------------------------------
test.describe("go2rtc streams", () => {
  const STREAMS = {
    porch: ["rtsp://me:secret@10.0.0.5/main"],
    yard: ["rtsp://10.0.0.6/main"],
  };
  async function open(app: FrigateApp) {
    await app.page.route("**/api/go2rtc/streams/**", (route) =>
      route.fulfill({ json: {} }),
    );
    const calls = recordRequests(app.page, (request) =>
      /go2rtc\/streams\/./.test(request.url()),
    );
    const saves = await openSettings(app, "?page=systemGo2rtcStreams", {
      rawPaths: { cameras: {}, go2rtc: { streams: STREAMS } },
    });
    return { saves, calls };
  }

  test("credentials stay hidden until shown", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await open(frigateApp);
    await button(page, /^porch/).click();
    const source = page.getByRole("textbox", { name: "Source 1" });
    await expect(source).not.toHaveValue(/secret/);
    await button(page, "Show Source 1").click();
    await expect(source).toHaveValue(STREAMS.porch[0]);
  });

  test("transcoding is written as ffmpeg options", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const { saves, calls } = await open(frigateApp);
    await button(page, /^yard/).click();
    await page.getByRole("switch", { name: /compatibility/ }).click();
    await page.getByRole("combobox", { name: "Video 1" }).selectOption("h264");
    await page.getByRole("combobox", { name: /Hardware/ }).selectOption("auto");
    await save(page).click();
    const url = "ffmpeg:rtsp://10.0.0.6/main#video=h264#audio=copy#hardware";
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0]).toEqual({
      requires_restart: 0,
      config_data: { go2rtc: { streams: { ...STREAMS, yard: [url] } } },
    });
    // only the stream that changed is restarted
    await expect
      .poll(() => calls.map(({ path }) => path))
      .toEqual([`go2rtc/streams/yard?src=${encodeURIComponent(url)}`]);
  });

  test("a rename removes the old name", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const { saves } = await open(frigateApp);
    await button(page, "Rename stream").last().click();
    await dialog(page).getByRole("textbox").fill("porch");
    await expect(dialog(page).getByText(/already exists/)).toBeVisible();
    await dialog(page).getByRole("textbox").fill("garden");
    await button(dialog(page) as never, "Rename stream").click();
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].config_data).toEqual({
      go2rtc: {
        streams: { porch: STREAMS.porch, garden: STREAMS.yard, yard: "" },
      },
    });
  });
});

// ---------------------------------------------------------------------------
test.describe("triggers", () => {
  const PARCEL = {
    enabled: true,
    type: "description",
    data: "a parcel on the step",
    threshold: 0.7,
    actions: ["sub_label"],
    friendly_name: "Parcel",
  };
  async function open(app: FrigateApp, query = "", triggers: object = {}) {
    await app.page.route("**/api/trigger/embedding**", (route) =>
      route.fulfill({ json: { success: true } }),
    );
    await app.page.route("**/api/trigger/embedding/**", (route) =>
      route.fulfill({ json: { success: true } }),
    );
    await app.page.route("**/api/triggers/status/**", (route) =>
      route.fulfill({ json: { success: true, triggers: {} } }),
    );
    const calls = recordRequests(app.page, (request) =>
      request.url().includes("/trigger/embedding"),
    );
    const saves = await openSettings(
      app,
      `?page=triggers&camera=front_door${query}`,
      {
        config: {
          semantic_search: { enabled: true },
          cameras: { front_door: { semantic_search: { triggers } } },
        } as never,
      },
    );
    return { calls, saves };
  }

  test("they need semantic search", async ({ frigateApp }) => {
    await openSettings(frigateApp, "?page=triggers&camera=front_door");
    await expect(
      frigateApp.page.getByText("Semantic Search must be enabled"),
    ).toBeVisible();
    await expect(button(frigateApp.page, "Add Trigger")).toHaveCount(0);
  });

  test("a renamed trigger is made first, the old one deleted last", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const { calls, saves } = await open(frigateApp, "", { parcel: PARCEL });
    await button(page, "Edit").click();
    await dialog(page).getByRole("textbox", { name: "ID" }).fill("package");
    await save(dialog(page) as never).click();
    await expect(dialog(page)).toBeHidden();
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST trigger/embedding?camera_name=front_door&name=package",
      "DELETE trigger/embedding/front_door/parcel",
    ]);
    expect(saves).toEqual([
      {
        requires_restart: 0,
        update_topic: "config/cameras/front_door/semantic_search",
        config_data: {
          cameras: {
            front_door: {
              semantic_search: { triggers: { parcel: "", package: PARCEL } },
            },
          },
        },
      },
    ]);
  });

  test("a link from Explore starts one for that object", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const { saves } = await open(frigateApp, "&event_id=123.4-abc");
    await expect(dialog(page)).toBeVisible();
    await expect(page).not.toHaveURL(/event_id/);
    await dialog(page).getByRole("textbox", { name: "Name" }).fill("Red Car");
    await save(dialog(page) as never).click();
    await expect(dialog(page)).toBeHidden();
    expect(saves[0].config_data).toEqual({
      cameras: {
        front_door: {
          semantic_search: {
            triggers: {
              red_car: {
                enabled: true,
                type: "thumbnail",
                data: "123.4-abc",
                threshold: 0.5,
                actions: [],
                friendly_name: "Red Car",
              },
            },
          },
        },
      },
    });
  });
});

// ---------------------------------------------------------------------------
test.describe("masks and zones", () => {
  // the API returns zone filters with their defaults filled in
  const FILTERS = {
    person: {
      min_area: 5000,
      max_area: 24000000,
      min_ratio: 0,
      max_ratio: 24000000,
      threshold: 0.7,
      min_score: 0.5,
      mask: {},
    },
  };
  const open = (app: FrigateApp, query = "") =>
    openSettings(app, `?page=masksAndZones&camera=front_door${query}`, {
      config: {
        profiles: { armed: { friendly_name: "Armed" } },
        cameras: {
          front_door: {
            zones: {
              driveway: {
                coordinates: SQUARE,
                enabled: true,
                inertia: 3,
                loitering_time: 0,
                objects: [],
                filters: FILTERS,
                color: [128, 128, 0],
              },
            },
            review: { alerts: { required_zones: ["driveway"] } },
            snapshots: { required_zones: ["driveway"] },
            mqtt: { required_zones: ["driveway"] },
            profiles: {
              armed: {
                zones: { driveway: { coordinates: SQUARE, inertia: 6 } },
                review: { alerts: { required_zones: ["driveway"] } },
              },
            },
          },
        },
      } as never,
    });
  const field = (page: Page, name: string | RegExp) =>
    page.getByRole("textbox", { name, exact: typeof name === "string" });

  test("naming a zone keeps its id", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp);
    await button(page, "Edit").click();
    await field(page, "Name").fill("Main Driveway");
    await expect(field(page, "ID")).toHaveValue("driveway");
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0]).toEqual({
      requires_restart: 0,
      update_topic: "config/cameras/front_door/zones",
      config_data: {
        cameras: {
          front_door: {
            zones: {
              driveway: {
                coordinates: SQUARE,
                enabled: true,
                inertia: 3,
                loitering_time: 0,
                friendly_name: "Main Driveway",
              },
            },
          },
        },
      },
    });
  });

  test("renaming a zone moves every reference in one request", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp);
    await button(page, "Edit").click();
    await field(page, "ID").fill("front_drive");
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0]).toEqual({
      requires_restart: 1,
      update_topic: "config/cameras/front_door/zones",
      config_data: {
        cameras: {
          front_door: {
            zones: {
              driveway: null,
              front_drive: {
                coordinates: SQUARE,
                enabled: true,
                filters: FILTERS,
                inertia: 3,
                loitering_time: 0,
              },
            },
            review: { alerts: { required_zones: ["front_drive"] } },
            snapshots: { required_zones: ["front_drive"] },
            mqtt: { required_zones: ["front_drive"] },
            profiles: {
              armed: {
                review: { alerts: { required_zones: ["front_drive"] } },
                zones: {
                  driveway: null,
                  front_drive: { coordinates: SQUARE, inertia: 6 },
                },
              },
            },
          },
        },
      },
    });
  });

  test("deleting a zone drops every reference in one request", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp);
    await button(page, "Delete").click();
    await button(dialog(page) as never, "Delete").click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0]).toEqual({
      requires_restart: 1,
      update_topic: "config/cameras/front_door/zones",
      config_data: {
        cameras: {
          front_door: {
            zones: { driveway: null },
            review: { alerts: { required_zones: [] } },
            snapshots: { required_zones: [] },
            mqtt: { required_zones: [] },
            profiles: {
              armed: {
                review: { alerts: { required_zones: [] } },
                zones: { driveway: null },
              },
            },
          },
        },
      },
    });
  });

  test("speed estimation tried and left off deletes nothing", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp);
    await button(page, "Edit").click();
    const speed = page.getByRole("switch", { name: "Speed Estimation" });
    await speed.click();
    await expect(save(page)).toBeDisabled();
    for (const line of ["A", "B", "C", "D"]) {
      await field(page, new RegExp(`^Line ${line} distance`)).fill("5");
    }
    await expect(save(page)).toBeEnabled();
    await speed.click();
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(JSON.stringify(saves[0])).not.toContain("distances");
  });

  test("inertia below 1 blocks saving", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp);
    await button(page, "Edit").click();
    await field(page, "Inertia").fill("0");
    await expect(page.getByText("Inertia must be above 0.")).toBeVisible();
    await expect(save(page)).toBeDisabled();
    await field(page, "Inertia").fill("5");
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0]).toMatchObject({
      config_data: {
        cameras: { front_door: { zones: { driveway: { inertia: 5 } } } },
      },
    });
  });

  test("a mask is drawn, closed, adjusted and saved", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp);
    await button(page, "New Motion Mask").click();
    const canvas = page.locator(".shape-canvas");
    const box = (await canvas.boundingBox())!;
    const at = (x: number, y: number) =>
      [box.x + x * box.width, box.y + y * box.height] as const;
    await expect(save(page)).toBeDisabled();
    for (const [x, y] of [
      [0.6, 0.6],
      [0.8, 0.6],
      [0.8, 0.8],
      [0.6, 0.8],
    ]) {
      await page.mouse.click(...at(x, y));
    }
    await expect(page.getByText("4 points")).toBeVisible();
    await page.mouse.click(...at(0.6, 0.6));
    await expect(save(page)).toBeEnabled();

    // a click on a side adds a point, right click takes it away again
    await page.mouse.click(...at(0.7, 0.6));
    await expect(page.getByText("5 points")).toBeVisible();
    await button(page, "Point 2").click({ button: "right" });
    await expect(page.getByText("4 points")).toBeVisible();

    // drag a corner
    await page.mouse.move(...at(0.8, 0.8));
    await page.mouse.down();
    await page.mouse.move(...at(0.9, 0.9), { steps: 3 });
    await page.mouse.up();

    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    const mask = (
      saves[0].config_data as {
        cameras: {
          front_door: {
            motion: {
              mask: { motion_mask_1: { coordinates: string } };
            };
          };
        };
      }
    ).cameras.front_door.motion.mask.motion_mask_1;
    expect(mask).toMatchObject({
      friendly_name: "Motion Mask 1",
      enabled: true,
    });
    const drawn = mask.coordinates.split(",").map(Number);
    [0.6, 0.6, 0.8, 0.6, 0.9, 0.9, 0.6, 0.8].forEach((value, index) =>
      expect(drawn[index]).toBeCloseTo(value, 1),
    );
  });

  test("a link from Explore proposes an object mask", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp, "&object_mask=0.4,0.2,0.2,0.4");
    await expect(page.getByText("4 points")).toBeVisible();
    await page
      .getByRole("combobox", { name: "Objects" })
      .selectOption("person");
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].config_data).toEqual({
      cameras: {
        front_door: {
          objects: {
            filters: {
              person: {
                mask: {
                  object_mask_1: {
                    friendly_name: "Object Mask 1",
                    enabled: true,
                    coordinates: "0.47,0.57,0.53,0.57,0.53,0.63,0.47,0.63",
                  },
                },
              },
            },
          },
        },
      },
    });
  });
});
