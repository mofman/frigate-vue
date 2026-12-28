/** A stand-in for the config API that remembers what the settings page saves. */
import type { Page, Request } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { FrigateApp } from "../fixtures/frigate-test";
import {
  configFactory,
  deepMerge,
  type BASE_CONFIG,
  type DeepPartial,
} from "../fixtures/mock-data/config";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const CONFIG_SCHEMA = JSON.parse(
  readFileSync(
    resolve(__dirname, "../fixtures/mock-data/config-schema.json"),
    "utf-8",
  ),
) as Record<string, unknown>;

export type SaveBody = {
  requires_restart: number;
  update_topic?: string;
  config_data: Record<string, unknown>;
  replace_paths?: string[];
};

type Options = {
  config?: DeepPartial<typeof BASE_CONFIG>;
  rawPaths?: unknown;
  /** change what merging cannot, such as removing keys of the base config */
  prepare?: (config: typeof BASE_CONFIG) => void;
};

/** Open a settings page; returns every body sent to config/set, in order. */
export async function openSettings(
  app: FrigateApp,
  query: string,
  { config: overrides, rawPaths, prepare }: Options = {},
): Promise<SaveBody[]> {
  const { page } = app;
  const saves: SaveBody[] = [];
  // a copy, or `prepare` would change the config of the next test as well
  let config = structuredClone(configFactory(overrides));
  prepare?.(config);

  await page.route("**/api/config/schema.json", (route) =>
    route.fulfill({ json: CONFIG_SCHEMA }),
  );
  await page.route("**/api/config/raw_paths", (route) =>
    route.fulfill({
      json: rawPaths ?? { cameras: {}, go2rtc: { streams: {} } },
    }),
  );
  await page.route("**/api/config", (route) => route.fulfill({ json: config }));
  await page.route("**/api/config/set", (route) => {
    const body = route.request().postDataJSON() as SaveBody;
    saves.push(body);
    config = deepMerge(config, body.config_data as DeepPartial<typeof config>);
    return route.fulfill({ json: { success: true } });
  });

  await app.goto(`/settings${query}`);
  return saves;
}

/** Bodies of the requests a page makes to an endpoint. */
export function recordRequests(
  page: Page,
  match: (request: Request) => boolean,
): { method: string; path: string; body: unknown }[] {
  const calls: { method: string; path: string; body: unknown }[] = [];
  page.on("request", (request) => {
    if (!match(request)) return;
    const url = new URL(request.url());
    calls.push({
      method: request.method(),
      path: `${url.pathname.replace(/^\/api\//, "")}${url.search}`,
      body: request.postData() ? (request.postDataJSON() as unknown) : null,
    });
  });
  return calls;
}
