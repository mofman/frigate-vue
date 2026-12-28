/** Settings: the purpose-built fields, and exactly what they save. */
import type { Page } from "@playwright/test";
import { test, expect, type FrigateApp } from "../fixtures/frigate-test";
import { openSettings, recordRequests } from "../helpers/settings";

const save = (page: Page) =>
  page.getByRole("button", { name: "Save", exact: true });
const unsaved = (page: Page) =>
  page.getByText("You have unsaved changes", { exact: true });
const option = (page: Page, name: string | RegExp) =>
  page.getByRole("option", { name, exact: typeof name === "string" });

// ---------------------------------------------------------------------------
const RESTREAMS = {
  dome_main: ["rtsp://user:pass@192.168.0.20:554/Stream1"],
  dome_sub: ["rtsp://user:pass@192.168.0.20:554/Stream2"],
};
type Input = { path: string; roles: string[]; input_args?: string };

function openFfmpeg(app: FrigateApp, inputs: Input[], raw = inputs) {
  return openSettings(app, "?page=cameraFfmpeg&camera=front_door", {
    config: { go2rtc: { streams: RESTREAMS } } as never,
    rawPaths: {
      cameras: { front_door: { ffmpeg: { inputs: raw } } },
      go2rtc: { streams: RESTREAMS },
    },
    prepare: (config) => {
      config.cameras.front_door.ffmpeg.inputs = inputs as never;
    },
  });
}
const savedInputs = (body: { config_data: unknown }) =>
  (
    body.config_data as {
      cameras: { front_door: { ffmpeg: { inputs: Input[] } } };
    }
  ).cameras.front_door.ffmpeg.inputs;

test.describe("camera streams", () => {
  const manual = { path: "rtsp://10.0.0.1:554/video", roles: ["detect"] };
  const restream = {
    path: "rtsp://127.0.0.1:8554/dome_main",
    roles: ["detect"],
    input_args: "preset-rtsp-restream",
  };

  test("picking a restream sets its url and preset", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await openFfmpeg(frigateApp, [manual]);
    await expect(
      page.getByRole("radio", { name: "Manual input path" }),
    ).toBeChecked();
    await expect(page.getByRole("textbox", { name: "Input path" })).toHaveValue(
      manual.path,
    );
    await page.getByRole("radio", { name: "Restream (go2rtc)" }).click();
    const stream = page.getByRole("combobox", { name: /go2rtc stream/i });
    await stream.click();
    await stream.fill("sub");
    await expect(option(page, "dome_main")).toBeHidden();
    await option(page, "dome_sub").click();
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(savedInputs(saves[0])[0]).toMatchObject({
      path: "rtsp://127.0.0.1:8554/dome_sub",
      input_args: "preset-rtsp-restream",
    });
  });

  test("going back to a manual url drops the preset", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openFfmpeg(frigateApp, [restream]);
    await expect(
      page.getByRole("combobox", { name: /go2rtc stream/i }),
    ).toHaveValue("dome_main");
    await page.getByRole("radio", { name: "Manual input path" }).click();
    await expect(page.getByRole("textbox", { name: "Input path" })).toHaveValue(
      restream.path,
    );
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(savedInputs(saves[0])[0].input_args).not.toBe(restream.input_args);
  });

  test("reveals the right credentials after a stream is removed", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const sub = "rtsp://admin:subpw@10.0.0.1:554/sub";
    await openFfmpeg(
      frigateApp,
      [
        { path: "rtsp://*:*@10.0.0.1:554/main", roles: ["record"] },
        { path: "rtsp://*:*@10.0.0.1:554/sub", roles: ["detect"] },
      ],
      [
        { path: "rtsp://admin:mainpw@10.0.0.1:554/main", roles: ["record"] },
        { path: sub, roles: ["detect"] },
      ],
    );
    const paths = page.getByRole("textbox", { name: "Input path" });
    await expect(paths).toHaveCount(2);
    await expect(paths.nth(1)).toHaveValue(/\*:\*@/);
    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(paths).toHaveCount(1);
    await paths.focus();
    await expect(paths).toHaveValue(sub);
  });

  test("tells streams with the same masked url apart by role", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const path = "rtsp://*:*@10.0.0.1:554/live";
    const record = "rtsp://admin:one@10.0.0.1:554/live";
    const detect = "rtsp://viewer:two@10.0.0.1:554/live";
    await openFfmpeg(
      frigateApp,
      [
        { path, roles: ["record"] },
        { path, roles: ["detect"] },
      ],
      [
        { path: record, roles: ["record"] },
        { path: detect, roles: ["detect"] },
      ],
    );
    const paths = page.getByRole("textbox", { name: "Input path" });
    await paths.nth(0).focus();
    await expect(paths.nth(0)).toHaveValue(record);
    await paths.nth(1).focus();
    await expect(paths.nth(1)).toHaveValue(detect);
    await expect(unsaved(page)).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------
type LiveOptions = {
  restreams?: Record<string, string[]>;
  streams?: Record<string, string>;
  bitrates?: Record<string, number>;
};
async function openLive(app: FrigateApp, options: LiveOptions = {}) {
  await app.page.route("**/api/go2rtc/streams/*/bitrate", (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-2);
    const kbps = options.bitrates?.[name ?? ""];
    return kbps === undefined
      ? route.fulfill({ status: 502, json: { success: false } })
      : route.fulfill({ json: { success: true, kbps } });
  });
  return openSettings(app, "?page=cameraLivePlayback&camera=front_door", {
    prepare: (config) => {
      config.go2rtc.streams = (options.restreams ?? {
        front_door_main: ["rtsp://192.168.0.20:554/main"],
        front_door_sub: ["rtsp://192.168.0.20:554/sub"],
      }) as never;
      Object.assign(config.cameras.front_door.live, {
        streams: options.streams ?? {
          Sub: "front_door_sub",
          Main: "front_door_main",
        },
        transcode: {
          enabled: false,
          qualities: [
            { height: 720, bitrate: 1200 },
            { height: 480, bitrate: 500 },
          ],
        },
      });
    },
  });
}
const streamNames = (page: Page) =>
  page
    .getByRole("textbox", { name: "Stream name" })
    .evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );
const savedLive = (body: { config_data: unknown }) =>
  (
    body.config_data as {
      cameras: {
        front_door: {
          live: {
            streams: Record<string, string>;
            transcode: Record<string, unknown>;
          };
        };
      };
    }
  ).cameras.front_door.live;

test.describe("live streams", () => {
  const order = (page: Page, names: string[]) =>
    expect.poll(() => streamNames(page)).toEqual(names);
  const transcode = (page: Page) =>
    page.getByRole("switch", { name: "Enable transcoded streams" });

  test("dragging a stream saves the new order", async ({ frigateApp }) => {
    test.skip(frigateApp.isMobile, "mouse drag");
    const { page } = frigateApp;
    const saves = await openLive(frigateApp);
    await order(page, ["Sub", "Main"]);
    const handles = page.getByRole("button", { name: "Drag to reorder" });
    await handles.nth(1).scrollIntoViewIfNeeded();
    const from = await handles.nth(1).boundingBox();
    const to = await handles.nth(0).boundingBox();
    if (!from || !to) throw new Error("no drag handle");
    await page.mouse.move(from.x + 10, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 10, to.y - 12, { steps: 12 });
    await page.mouse.up();
    await order(page, ["Main", "Sub"]);
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].replace_paths).toEqual(["cameras.front_door.live.streams"]);
    expect(Object.keys(savedLive(saves[0]).streams)).toEqual(["Main", "Sub"]);
  });

  test("the arrow keys reorder and keep the focus", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await openLive(frigateApp);
    await order(page, ["Sub", "Main"]);
    const handle = page.getByRole("button", { name: "Drag to reorder" });
    await handle.nth(1).focus();
    await page.keyboard.press("ArrowUp");
    await order(page, ["Main", "Sub"]);
    await expect(handle.nth(0)).toBeFocused();
  });

  test("typing through another name keeps both streams", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openLive(frigateApp, {
      streams: { front: "front_door_main", fron: "front_door_sub" },
    });
    const name = page.getByRole("textbox", { name: "Stream name" }).nth(1);
    await expect(name).toHaveValue("fron");
    await name.focus();
    await name.evaluate((input: HTMLInputElement) =>
      input.setSelectionRange(input.value.length, input.value.length),
    );
    await page.keyboard.type("t_hd");
    await expect(name).toBeFocused();
    await order(page, ["front", "front_hd"]);
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(savedLive(saves[0]).streams).toMatchObject({
      front: "front_door_main",
      front_hd: "front_door_sub",
    });
  });

  test("transcoding adds its streams and pins the source", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openLive(frigateApp);
    await transcode(page).click();
    await order(page, ["Sub", "Main", "720p", "480p"]);
    await expect(page.getByText("Transcoded", { exact: true })).toHaveCount(2);
    await transcode(page).click();
    await order(page, ["Sub", "Main"]);
    await expect(save(page)).toBeDisabled();
    await transcode(page).click();
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(savedLive(saves[0]).transcode).toMatchObject({
      enabled: true,
      source: "front_door_sub",
    });
  });

  test("auto order sorts by bitrate, unknown last", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await openLive(frigateApp, { bitrates: { front_door_main: 4000 } });
    await transcode(page).click();
    await page.getByRole("button", { name: "Auto order" }).click();
    await order(page, ["Main", "720p", "480p", "Sub"]);
    await expect(page.getByText("4000 kbps")).toBeVisible();
    await expect(page.getByText("1200 kbps (set)")).toBeVisible();
    await expect(page.getByText("Couldn't measure")).toBeVisible();
  });

  test("transcoding needs a restream", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await openLive(frigateApp, {
      restreams: {},
      streams: { front_door: "front_door" },
    });
    await expect(transcode(page)).toBeDisabled();
    await expect(
      page.getByText(/need a go2rtc stream to read from/),
    ).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
const PLUS_MODEL = {
  id: "abc123",
  name: "yolov9-s",
  baseModel: "yolov9",
  trainDate: "2026-01-02T03:04:05Z",
  isBaseModel: true,
  supportedDetectors: ["openvino"],
  width: 320,
  height: 320,
};
type Model = { scene: string; devices: string[]; [key: string]: unknown };

async function openModels(
  app: FrigateApp,
  models: Model[],
  plusModels?: unknown[],
  hardware?: unknown[],
) {
  if (plusModels) {
    await app.page.route("**/api/plus/models", (route) =>
      route.fulfill({ json: plusModels }),
    );
  }
  if (hardware) {
    await app.page.route("**/api/hardware/probe**", (route) =>
      route.fulfill({ json: hardware }),
    );
  }
  return openSettings(app, "?page=systemDetectorsAndModel", {
    prepare: (config) => {
      Object.assign(config, { models, plus: { enabled: !!plusModels } });
    },
  });
}
const savedModels = (body: { config_data: unknown }) =>
  (body.config_data as { models: Model[] }).models;

test.describe("detection models", () => {
  const content = (page: Page) => page.locator(".settings-view__content");
  const count = (page: Page) => page.getByLabel("Detectors", { exact: true });

  test("shareable hardware offers every unit and a count", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await openModels(frigateApp, [
      { scene: "default", devices: ["openvino:GPU.0"] },
    ]);
    await expect(count(page)).toHaveValue("1");
    await expect(count(page).locator("option").first()).toHaveText(
      /^\s*1 .*Recommended for 3 cameras/,
    );
    await page.getByRole("checkbox").nth(1).check();
    await count(page).selectOption("4");
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(savedModels(saves[0])).toHaveLength(1);
    expect(savedModels(saves[0])[0].devices).toEqual([
      "openvino:GPU.0",
      "openvino:GPU.1",
      "openvino:GPU.0",
      "openvino:GPU.1",
    ]);
  });

  test("a unit another model uses cannot be picked", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await openModels(frigateApp, [
      // without an index this is the first unit
      { scene: "default", devices: ["edgetpu:pci"] },
      { scene: "outdoor", devices: ["edgetpu:pci:1"] },
    ]);
    const units = page.getByRole("checkbox");
    await expect(units.nth(0)).toBeChecked();
    await expect(units.nth(1)).not.toBeChecked();
    await expect(units.nth(1)).toBeDisabled();
    await expect(count(page)).toHaveCount(0);
  });

  test("a new model needs a scene and keeps the focus", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await openModels(frigateApp, [{ scene: "default", devices: ["cpu"] }]);
    await page.getByRole("button", { name: "Add model" }).click();
    const scene = page.locator("#model-1-scene");
    await expect(scene).toHaveValue("");
    await expect(save(page)).toBeDisabled();
    await scene.pressSequentially("thermal");
    await expect(scene).toHaveValue("thermal");
    await expect(scene).toBeFocused();
  });

  test("blocks models that cannot work together", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await openModels(frigateApp, [
      { scene: "default", devices: ["cpu"] },
      { scene: "driveway", devices: ["cpu"] },
    ]);
    await expect(content(page)).toContainText(
      "The Default and driveway models use the same model file",
    );
    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(content(page)).toContainText(
      "One model must use the default scene",
    );
    await expect(save(page)).toBeDisabled();
  });

  test("a Frigate+ model saves only its reference", async ({ frigateApp }) => {
    const { page } = frigateApp;
    const saves = await openModels(
      frigateApp,
      [
        {
          scene: "default",
          devices: ["openvino:GPU.0"],
          path: "/config/custom.onnx",
          width: 320,
          height: 320,
          input_dtype: "float",
          model_type: "yolo-generic",
        },
      ],
      [PLUS_MODEL],
    );
    await expect(content(page)).toContainText("Intel GPU • 3 cameras");
    await page.getByRole("radio", { name: "Frigate+" }).click();
    const picker = page.getByRole("combobox", {
      name: "Available Frigate+ models",
    });
    await expect(picker).toContainText("yolov9-s");
    await picker.selectOption("abc123");
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    const [model] = savedModels(saves[0]);
    expect(model.path).toBe("plus://abc123");
    for (const field of ["width", "input_dtype", "model_type"]) {
      expect(model).not.toHaveProperty(field);
    }
  });

  test("Hailo models are told apart by device", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await openModels(
      frigateApp,
      [{ scene: "default", devices: ["hailo:PCIe"], path: "/config/a.hef" }],
      ["hailo8l", "hailo8r"].map((hailoDevice) => ({
        ...PLUS_MODEL,
        id: hailoDevice,
        supportedDetectors: ["hailo8l", "hailo"],
        hailoDevice,
      })),
      [
        {
          key: "hailo",
          detector: "hailo",
          name: "Hailo",
          units: [{ device: "hailo:PCIe", label: "hailo0" }],
          count: 1,
          unlimited: true,
        },
      ],
    );
    await page.getByRole("radio", { name: "Frigate+" }).click();
    const options = page
      .getByRole("combobox", { name: "Available Frigate+ models" })
      .locator("option:enabled");
    await expect(options).toHaveText([/hailo8l/, /hailo8r/]);
  });
});

// ---------------------------------------------------------------------------
test.describe("camera scene", () => {
  const open = (app: FrigateApp, scenes: string[], scene?: string) =>
    openSettings(app, "?page=cameraDetect&camera=front_door", {
      prepare: (config) => {
        Object.assign(config, {
          models: scenes.map((item) => ({ scene: item, devices: ["cpu"] })),
        });
        if (scene) Object.assign(config.cameras.front_door.detect, { scene });
      },
    });
  const scene = (page: Page) => page.getByLabel("Detect scene");

  test("is only offered when there is a choice", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await open(frigateApp, ["default"]);
    await expect(page.getByLabel("Detect FPS")).toBeVisible();
    await expect(scene(page)).toHaveCount(0);
    await open(frigateApp, ["default", "thermal"]);
    await expect(scene(page).locator("option")).toHaveText([
      "Default",
      "thermal",
    ]);
  });

  test("keeps a saved scene no model uses", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await open(frigateApp, ["default"], "garage");
    await expect(scene(page).locator("option")).toHaveText([
      "Default",
      "garage",
    ]);
  });
});

// ---------------------------------------------------------------------------
async function openGenai(app: FrigateApp, entry: object, info: object) {
  await app.page.route("**/api/genai/models", (route) =>
    route.fulfill({
      json: { audio: { supports_embeddings: true, ...info } },
    }),
  );
  return openSettings(app, "?page=integrationGenerativeAi", {
    prepare: (config) => {
      Object.assign(config, { genai: { audio: entry } });
    },
  });
}

test.describe("generative AI providers", () => {
  const model = (page: Page) => page.locator("#field-audio-model");
  const provider = (page: Page) => page.locator("#field-audio-provider");
  const transcribe = (page: Page) =>
    page.locator("#field-audio-roles").getByRole("switch", {
      name: /transcri/i,
    });
  const openai = {
    provider: "openai",
    model: "gpt-4o",
    roles: ["descriptions"],
  };

  test("keeps a saved role the provider cannot confirm", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await openGenai(
      frigateApp,
      { provider: "llamacpp", model: "stale", roles: ["transcribe"] },
      { models: ["qwen3-asr"], supports_transcription: false },
    );
    await expect(transcribe(page)).toBeChecked();
    await page.waitForTimeout(400);
    await expect(transcribe(page)).toBeChecked();
    await expect(unsaved(page)).toHaveCount(0);
  });

  test("a model does not carry over to another provider", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await openGenai(frigateApp, openai, {
      models: ["gpt-4o", "qwen3"],
      supports_transcription: true,
    });
    await expect(model(page)).toHaveValue("gpt-4o");
    await provider(page).selectOption("llamacpp");
    await expect(model(page)).toHaveValue("");
    await expect(unsaved(page)).toBeVisible();
    await model(page).click();
    await option(page, "qwen3").click();
    await provider(page).selectOption("openai");
    // everything is as saved again, so there is nothing left to save
    await expect(model(page)).toHaveValue("gpt-4o");
    await expect(unsaved(page)).toHaveCount(0);
  });

  test("picking a model that cannot transcribe drops the role", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await openGenai(
      frigateApp,
      { provider: "llamacpp", model: "qwen3-asr", roles: ["transcribe"] },
      {
        models: ["qwen3-asr", "text-only"],
        supports_transcription: true,
        model_capabilities: {
          "qwen3-asr": { supports_transcription: true },
          "text-only": { supports_transcription: false },
        },
      },
    );
    await expect(transcribe(page)).toBeChecked();
    await model(page).click();
    await option(page, "text-only").click();
    await expect(transcribe(page)).toHaveCount(0);
    await expect(unsaved(page)).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
test.describe("semantic search", () => {
  const open = (app: FrigateApp, semantic_search: object) =>
    openSettings(app, "?page=integrationSemanticSearch", {
      prepare: (config) => {
        Object.assign(config, {
          genai: { llama: { provider: "llamacpp", roles: ["embeddings"] } },
        });
        Object.assign(config.semantic_search, semantic_search);
      },
    });
  const NOT_APPLICABLE = "Not applicable for GenAI providers";

  test("a provider with the default size is not an edit", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    await open(frigateApp, { enabled: true, model: "llama" });
    await expect(page.getByText(NOT_APPLICABLE)).toBeAttached();
    await page.waitForTimeout(400);
    await expect(unsaved(page)).toHaveCount(0);
    await expect(save(page)).toBeDisabled();
  });

  test("choosing a provider removes a configured size", async ({
    frigateApp,
  }) => {
    const { page } = frigateApp;
    const saves = await open(frigateApp, {
      enabled: true,
      model: "jinav2",
      model_size: "large",
    });
    await page.locator("#field-model").selectOption("llama");
    await expect(page.getByText(NOT_APPLICABLE)).toBeAttached();
    await save(page).click();
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].config_data).toEqual({
      semantic_search: { model: "llama", model_size: "" },
    });
  });

  test("reindexing asks first", async ({ frigateApp }) => {
    const { page } = frigateApp;
    await page.route("**/api/reindex", (route) =>
      route.fulfill({ json: { success: true } }),
    );
    const calls = recordRequests(page, (request) =>
      request.url().endsWith("/api/reindex"),
    );
    await open(frigateApp, { enabled: true, model: "jinav2" });
    await page.getByRole("button", { name: "Reindex Now" }).click();
    expect(calls).toEqual([]);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reindex" })
      .click();
    await expect.poll(() => calls.map((call) => call.method)).toEqual(["PUT"]);
  });
});

// ---------------------------------------------------------------------------
test("the analytics report loads on demand", async ({ frigateApp }) => {
  const { page } = frigateApp;
  await page.route("**/api/analytics/preview", (route) =>
    route.fulfill({ json: { schema_version: 1 } }),
  );
  const calls = recordRequests(page, (request) =>
    request.url().includes("analytics/preview"),
  );
  await openSettings(frigateApp, "?page=systemTelemetry");
  const button = page.getByRole("button", { name: "Preview the report" });
  await expect(button).toBeVisible();
  expect(calls).toHaveLength(0);
  await button.click();
  await expect(page.getByTestId("analytics-preview")).toContainText(
    '"schema_version": 1',
  );
  expect(calls).toHaveLength(1);
});

test("Birdseye order saves at once", async ({ frigateApp }) => {
  const { page } = frigateApp;
  const saves = await openSettings(frigateApp, "?page=systemBirdseye");
  const handles = page.getByRole("button", { name: "Drag to reorder" });
  await handles.nth(1).focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0]).toMatchObject({
    requires_restart: 0,
    update_topic: "config/cameras/*/birdseye",
  });
  const { cameras } = saves[0].config_data as {
    cameras: Record<string, { birdseye: { order: number } }>;
  };
  expect(Object.values(cameras).map((item) => item.birdseye.order)).toEqual([
    0, 10, 20,
  ]);
});

test("notifications for one camera save with the page", async ({
  frigateApp,
}) => {
  const { page } = frigateApp;
  const saves = await openSettings(frigateApp, "?page=notifications");
  await page.getByLabel("Email").fill("me@example.com");
  await page.getByRole("switch", { name: "Front Door" }).click();
  await save(page).click();
  await expect.poll(() => saves.length).toBe(2);
  const sent = saves.map((body) => body.config_data);
  expect(sent).toContainEqual({
    cameras: { front_door: { notifications: { enabled: true } } },
  });
  expect(sent).toContainEqual({
    notifications: { email: "me@example.com" },
  });
  await expect(unsaved(page)).toHaveCount(0);
});

test("review zones limit alerts", async ({ frigateApp }) => {
  const { page } = frigateApp;
  const saves = await openSettings(
    frigateApp,
    "?page=cameraReview&camera=front_door",
    {
      prepare: (config) => {
        Object.assign(config.cameras.front_door, {
          zones: { porch: { coordinates: "0,0,1,0,1,1", objects: [] } },
        });
      },
    },
  );
  await page.getByRole("checkbox", { name: "porch" }).first().check();
  await save(page).click();
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0].config_data).toEqual({
    cameras: {
      front_door: { review: { alerts: { required_zones: ["porch"] } } },
    },
  });
});
