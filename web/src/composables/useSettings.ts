/**
 * State shared by everything on the settings page: which page and camera are
 * open, the profile being edited, and the edits not saved yet. Edits survive
 * moving between pages and are only dropped once the saved config is back, so
 * a form never flashes its old values.
 */
import {
  computed,
  inject,
  provide,
  reactive,
  shallowReactive,
  shallowRef,
  watch,
  type InjectionKey,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { errorMessage, http, HttpError } from "@/api/http";
import { invalidate, refetch, useQuery } from "@/api/query";
import { useIsAdmin, useProfile } from "@/composables/useFrigate";
import { useRestart } from "@/composables/useRestart";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import type { FrigateConfig } from "@/settings/configTypes";
import { isReplayCamera } from "@/settings/constants";
import type { ConfigSectionData, FormSchema } from "@/settings/formTypes";
import {
  pageNeedsCamera,
  resolvePage,
  sectionForPage,
  type SettingsPage,
} from "@/settings/pages";
import {
  CAMERA_PAGE_BY_SECTION,
  GLOBAL_PAGE_BY_SECTION,
} from "@/settings/sectionPages";
import {
  parseDraftKey,
  pendingChanges,
  resetRequest,
  resolveSectionForm,
  saveRequest,
  sectionSavePayload,
  type PendingChange,
  type SectionForm,
} from "@/settings/sectionForm";

const RESTART_TOAST_MS = 10_000;

export type Draft = {
  data: ConfigSectionData;
  /** saving is blocked while the form has errors */
  invalid: boolean;
};

type SaveResponse = { go2rtc_synced?: boolean } | undefined;

/** A draft that is not a config section, eg the go2rtc streams. */
export type CustomDraft = {
  page: SettingsPage;
  changes: (data: ConfigSectionData) => PendingChange[];
  save: (data: ConfigSectionData) => Promise<void>;
};

type ProfilesResponse = {
  profiles?: { name: string; friendly_name: string }[];
  active_profile?: string | null;
};

/** The server's reason, including Pydantic's list of field errors. */
export function saveErrorDetail(error: unknown): string | undefined {
  if (!(error instanceof HttpError)) return undefined;
  const detail = (error.body as { detail?: unknown } | undefined)?.detail;
  if (!Array.isArray(detail)) return error.detail;
  return (detail as { loc?: string[]; msg?: string }[])
    .map(({ loc, msg }) => `${loc?.slice(1).join(".") ?? ""}: ${msg ?? ""}`)
    .join(", ");
}

function createSettings() {
  const { t } = useT(["views/settings", "components/dialog"]);
  const route = useRoute();
  const router = useRouter();
  const isAdmin = useIsAdmin();
  const { data: user } = useProfile();
  const { requestRestart } = useRestart();
  const { data: config, refresh } = useQuery<FrigateConfig>("config", {
    staleTime: 60_000,
    revalidateOnFocus: false,
  });
  const { data: schema } = useQuery<FormSchema>("config/schema.json", {
    staleTime: Infinity,
    revalidateOnFocus: false,
  });
  const { data: profileList, refresh: refreshProfiles } =
    useQuery<ProfilesResponse>("profiles");

  // --- page and camera, both in the url -----------------------------------
  const requested = computed(() => route.query.page as string | undefined);
  const page = computed(() => resolvePage(requested.value, isAdmin.value));
  const cameras = computed(() =>
    Object.values(config.value?.cameras ?? {})
      .filter((item) => item.enabled_in_config && !isReplayCamera(item.name))
      .sort((a, b) => a.ui.order - b.ui.order),
  );
  const lastCamera = shallowRef<string>();
  const camera = computed(() => {
    const wanted =
      (route.query.camera as string | undefined) ?? lastCamera.value;
    const found = cameras.value.find((item) => item.name === wanted);
    return (
      found ??
      cameras.value.find((item) => item.enabled) ??
      cameras.value[0]
    )?.name;
  });
  watch(camera, (name) => (lastCamera.value = name), { immediate: true });
  const cameraConfig = computed(() =>
    camera.value ? config.value?.cameras[camera.value] : undefined,
  );

  /** Where a page lives; camera pages carry the camera along. */
  function linkTo(target: SettingsPage, cameraName = camera.value) {
    return {
      path: "/settings",
      query: {
        page: target,
        ...(pageNeedsCamera(target) && cameraName
          ? { camera: cameraName }
          : {}),
      },
    };
  }
  function selectCamera(name: string) {
    lastCamera.value = name;
    void router.replace(linkTo(page.value, name));
  }

  // --- profiles -----------------------------------------------------------
  const profileNames = computed(() =>
    Object.keys(config.value?.profiles ?? {}).sort(),
  );
  const profileLabel = (name: string) =>
    profileList.value?.profiles?.find((item) => item.name === name)
      ?.friendly_name ??
    config.value?.profiles?.[name]?.friendly_name ??
    name;
  const profileByCamera = shallowReactive<Record<string, string | undefined>>(
    {},
  );
  const profile = computed(() =>
    camera.value ? profileByCamera[camera.value] : undefined,
  );
  function selectProfile(name: string | undefined) {
    if (camera.value) profileByCamera[camera.value] = name;
  }

  // --- drafts -------------------------------------------------------------
  const drafts = shallowReactive(new Map<string, Draft>());
  const customDrafts = new Map<string, CustomDraft>();
  const saving = shallowRef(false);
  const hasDrafts = computed(() => drafts.size > 0);

  // a camera or profile can disappear while its edits are still pending
  watch(config, (value) => {
    if (!value) return;
    const gone = (cameraName: string, profileName?: string) => {
      const found = value.cameras[cameraName];
      return !found || (!!profileName && !value.profiles?.[profileName]);
    };
    for (const [name, selected] of Object.entries(profileByCamera)) {
      if (selected && gone(name, selected)) profileByCamera[name] = undefined;
    }
    for (const key of [...drafts.keys()]) {
      const { cameraName, profileName } = parseDraftKey(key);
      if (cameraName && gone(cameraName, profileName)) drafts.delete(key);
    }
  });

  function formFor(key: string): SectionForm | undefined {
    if (!config.value || !schema.value) return undefined;
    return resolveSectionForm(parseDraftKey(key), config.value, schema.value);
  }

  /** The page that shows a draft. */
  function pageFor(key: string): string | undefined {
    const custom = customDrafts.get(key);
    if (custom) return custom.page;
    const { section, cameraName } = parseDraftKey(key);
    return (cameraName ? CAMERA_PAGE_BY_SECTION : GLOBAL_PAGE_BY_SECTION)[
      section
    ];
  }

  const draftsElsewhere = computed(() =>
    [...drafts.keys()].some((key) => {
      const { section, cameraName } = parseDraftKey(key);
      // the motion tuner edits part of the motion section
      const isTuner = page.value === "motionTuner" && section === "motion";
      return (
        (pageFor(key) !== page.value && !isTuner) ||
        (!!cameraName && cameraName !== camera.value)
      );
    }),
  );

  const changes = computed<PendingChange[]>(() =>
    [...drafts]
      .flatMap(([key, { data }]) => {
        const custom = customDrafts.get(key);
        if (custom) return custom.changes(data);
        const form = formFor(key);
        return form ? pendingChanges(form, data) : [];
      })
      .sort(
        (a, b) =>
          (a.cameraName ?? "").localeCompare(b.cameraName ?? "") ||
          a.fieldPath.localeCompare(b.fieldPath),
      ),
  );

  async function reloadConfig() {
    await refetch("config");
    invalidate("config/raw");
  }

  const restartAction = () => ({
    label: t("components/dialog:restart.button"),
    run: requestRestart,
  });

  /** A success that only counts once Frigate restarts. */
  const toastRestart = (message: string) =>
    showToast(message, "success", RESTART_TOAST_MS, restartAction());

  function toastSaved(needsRestart: boolean, response?: SaveResponse) {
    if (needsRestart) {
      toastRestart(t("toast.successRestartRequired"));
    } else if (response?.go2rtc_synced === false) {
      showToast(t("toast.go2rtcSyncFailed"), "warning");
    } else {
      showToast(t("toast.success"), "success");
    }
  }

  function toastError(error: unknown) {
    const detail = saveErrorDetail(error);
    showToast(
      detail
        ? t("toast.validationError", { message: detail })
        : `${t("toast.error")}: ${errorMessage(error)}`,
      "error",
      RESTART_TOAST_MS,
    );
  }

  /** Save the given drafts one after the other; the file has one writer. */
  async function save(keys: string[] = [...drafts.keys()]): Promise<boolean> {
    if (saving.value || keys.some((key) => drafts.get(key)?.invalid)) {
      return false;
    }
    saving.value = true;
    const saved: string[] = [];
    let needsRestart = false;
    let response: SaveResponse;
    let failure: unknown;
    try {
      for (const key of keys) {
        const draft = drafts.get(key);
        if (!draft) continue;
        try {
          const custom = customDrafts.get(key);
          const form = custom ? undefined : formFor(key);
          const payload = form && sectionSavePayload(form, draft.data);
          if (custom) {
            await custom.save(draft.data);
          } else if (payload) {
            const result = await http.put<SaveResponse>(
              "config/set",
              saveRequest(payload),
            );
            if (!response || result?.go2rtc_synced === false) response = result;
            needsRestart ||= payload.needsRestart;
          }
          saved.push(key);
        } catch (error) {
          failure = error;
        }
      }
      if (saved.length > 0) {
        await reloadConfig();
        for (const key of saved) drafts.delete(key);
      }
    } catch (error) {
      failure = error;
    } finally {
      saving.value = false;
    }

    const total = keys.length;
    const failed = total - saved.length;
    if (total === 1) {
      if (failure) toastError(failure);
      else toastSaved(needsRestart, response);
    } else if (failed === 0) {
      showToast(
        t(
          needsRestart
            ? "toast.saveAllSuccessRestartRequired"
            : "toast.saveAllSuccess",
          { count: total },
        ),
        "success",
        needsRestart ? RESTART_TOAST_MS : undefined,
        needsRestart ? restartAction() : undefined,
      );
    } else if (saved.length > 0) {
      showToast(
        t("toast.saveAllPartial", {
          count: total,
          successCount: saved.length,
          totalCount: total,
          failCount: failed,
        }),
        "warning",
        RESTART_TOAST_MS,
      );
    } else {
      showToast(t("toast.saveAllFailure"), "error", RESTART_TOAST_MS);
    }
    return !failure;
  }

  /**
   * Send a change that is not a draft, eg a reset or a new zone. Returns
   * whether it worked; the config is fresh by then.
   */
  async function apply(
    body: {
      requires_restart: 0 | 1 | number;
      update_topic?: string;
      config_data: unknown;
    },
    successMessage?: string,
  ): Promise<boolean> {
    saving.value = true;
    try {
      const response = await http.put<SaveResponse>("config/set", body);
      await reloadConfig();
      if (successMessage && body.requires_restart === 1) {
        toastRestart(successMessage);
      } else if (successMessage) showToast(successMessage, "success");
      else toastSaved(body.requires_restart === 1, response);
      return true;
    } catch (error) {
      toastError(error);
      return false;
    } finally {
      saving.value = false;
    }
  }

  const reset = (form: SectionForm) =>
    apply(resetRequest(form), t("toast.resetSuccess"));

  function discardAll() {
    drafts.clear();
    for (const name of Object.keys(profileByCamera)) {
      profileByCamera[name] = undefined;
    }
  }

  return reactive({
    config,
    schema,
    refresh,
    reloadConfig,
    isAdmin,
    user,
    requested,
    page,
    section: computed(() => sectionForPage(page.value)),
    cameras,
    camera,
    cameraConfig,
    selectCamera,
    linkTo,
    profileNames,
    profileLabel,
    profile,
    selectProfile,
    /** shows the profile picker before the first profile exists */
    profilesEnabled: shallowRef(false),
    activeProfile: computed(() => profileList.value?.active_profile),
    drafts,
    customDrafts,
    hasDrafts,
    draftsElsewhere,
    invalidDrafts: computed(() =>
      [...drafts.values()].some((draft) => draft.invalid),
    ),
    changes,
    saving,
    pageFor,
    save,
    apply,
    reset,
    discardAll,
    toastError,
    toastRestart,
    refreshProfiles,
  });
}

export type Settings = ReturnType<typeof createSettings>;
const settingsKey: InjectionKey<Settings> = Symbol("settings");

export function provideSettings(): Settings {
  const settings = createSettings();
  provide(settingsKey, settings);
  return settings;
}

export function useSettings(): Settings {
  const settings = inject(settingsKey);
  if (!settings) throw new Error("useSettings() outside the settings page");
  return settings;
}
