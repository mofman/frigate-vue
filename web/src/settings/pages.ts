/** The settings menu: which pages exist, their order, group and section. */
import {
  CAMERA_PAGE_BY_SECTION,
  GLOBAL_PAGE_BY_SECTION,
} from "@/settings/sectionPages";

export const SETTINGS_GROUPS = [
  {
    label: "general",
    views: ["uiSettings"],
  },
  {
    label: "globalConfig",
    views: [
      "profiles",
      "cameraManagement",
      "globalDetect",
      "globalObjects",
      "globalMotion",
      "globalFfmpeg",
      "globalRecording",
      "globalSnapshots",
      "globalReview",
      "globalAudioEvents",
      "globalLivePlayback",
      "globalTimestampStyle",
    ],
  },
  {
    label: "cameras",
    views: [
      "cameraDetect",
      "cameraObjects",
      "cameraMotion",
      "motionTuner",
      "cameraFfmpeg",
      "cameraRecording",
      "cameraSnapshots",
      "masksAndZones",
      "cameraReview",
      "cameraAudioEvents",
      "cameraAudioTranscription",
      "cameraBirdseye",
      "cameraLivePlayback",
      "cameraNotifications",
      "cameraFaceRecognition",
      "cameraLpr",
      "cameraOnvif",
      "cameraMqttConfig",
      "cameraTimestampStyle",
    ],
  },
  {
    label: "enrichments",
    views: [
      "integrationSemanticSearch",
      "integrationGenerativeAi",
      "integrationFaceRecognition",
      "integrationLpr",
      "integrationObjectClassification",
      "triggers",
      "integrationAudioTranscription",
    ],
  },
  {
    label: "system",
    views: [
      "systemGo2rtcStreams",
      "systemDetectorsAndModel",
      "systemDatabase",
      "systemMqtt",
      "systemBirdseye",
      "systemTls",
      "systemAuthentication",
      "systemNetworking",
      "systemProxy",
      "systemUi",
      "systemLogging",
      "systemEnvironmentVariables",
      "systemTelemetry",
    ],
  },
  {
    label: "users",
    views: ["users", "roles"],
  },
  {
    label: "notifications",
    views: ["notifications"],
  },
  {
    label: "frigateplus",
    views: ["frigateplus"],
  },
  {
    label: "maintenance",
    views: ["mediaSync", "regionGrid"],
  },
] as const;

export type SettingsPage = (typeof SETTINGS_GROUPS)[number]["views"][number];

export const DEFAULT_PAGE: SettingsPage = "uiSettings";

export const SETTINGS_PAGES: SettingsPage[] = SETTINGS_GROUPS.flatMap(
  (group) => [...group.views],
);

/** Pages a viewer may open. Everything else is admin only. */
export const VIEWER_PAGES: readonly SettingsPage[] = [
  "uiSettings",
  "notifications",
];

export type SectionPage = { section: string; level: "global" | "camera" };

const SECTION_BY_PAGE = new Map<string, SectionPage>([
  ...Object.entries(GLOBAL_PAGE_BY_SECTION).map(
    ([section, page]): [string, SectionPage] => [
      page,
      { section, level: "global" },
    ],
  ),
  ...Object.entries(CAMERA_PAGE_BY_SECTION).map(
    ([section, page]): [string, SectionPage] => [
      page,
      { section, level: "camera" },
    ],
  ),
]);

/** The config section a page edits, when the generic form renders it. */
export function sectionForPage(page: string): SectionPage | undefined {
  return SECTION_BY_PAGE.get(page);
}

/** Hand-built pages that work on one camera at a time. */
const CAMERA_PAGES: readonly string[] = [
  "masksAndZones",
  "motionTuner",
  "triggers",
  "regionGrid",
];

export function pageNeedsCamera(page: string): boolean {
  return (
    CAMERA_PAGES.includes(page) || sectionForPage(page)?.level === "camera"
  );
}

export function isSettingsPage(value: unknown): value is SettingsPage {
  return SETTINGS_PAGES.includes(value as SettingsPage);
}

/** The page to show for a requested id, given the user's role. */
export function resolvePage(value: unknown, isAdmin: boolean): SettingsPage {
  if (!isSettingsPage(value)) return DEFAULT_PAGE;
  return isAdmin || VIEWER_PAGES.includes(value) ? value : DEFAULT_PAGE;
}
