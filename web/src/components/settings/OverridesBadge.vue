<script setup lang="ts">
/**
 * Says that a section differs from what it inherits, and lists the fields:
 * for a global section, the cameras that override it; for a camera, what it
 * or the profile being edited changes.
 */
import { computed } from "vue";
import { ChevronDown } from "@lucide/vue";
import { i18next, i18nVersion } from "@/i18n";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import {
  getSectionConfig,
  pathMatchesHiddenPattern,
} from "@/settings/configDiff";
import {
  buildHiddenFieldContext,
  resolveHiddenFieldEntries,
} from "@/settings/configDiff";
import { overrideFieldLabel } from "@/settings/fieldText";
import {
  getCameraSectionDeltas,
  getCamerasOverridingSection,
  getProfileSectionDeltas,
  OVERRIDABLE_SECTIONS,
  type FieldDelta,
} from "@/settings/overrides";
import { profileColor } from "@/settings/profileColor";
import { CAMERA_PAGE_BY_SECTION } from "@/settings/sectionPages";
import type { SettingsPage } from "@/settings/pages";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";

const props = defineProps<{ section: string; level: "global" | "camera" }>();
const { t } = useT(["views/settings"]);
const settings = useSettings();

const MAX_FIELDS = 5;
const BADGE_SECTIONS = new Set(
  OVERRIDABLE_SECTIONS.map((item) => item.key).filter(
    (key) => key !== "birdseye" && key !== "audio_transcription",
  ),
);

const cameras = computed(() => {
  const { config, schema } = settings;
  if (props.level !== "global" || !config || !BADGE_SECTIONS.has(props.section))
    return [];
  const hidden = resolveHiddenFieldEntries(
    getSectionConfig(props.section, "global").hiddenFields,
    buildHiddenFieldContext(config, "global"),
  );
  return getCamerasOverridingSection(config, props.section, schema)
    .map((entry) => ({
      camera: entry.camera,
      deltas: entry.fieldDeltas.filter(
        ({ fieldPath }) =>
          !hidden.some((pattern) =>
            pathMatchesHiddenPattern(fieldPath, pattern),
          ),
      ),
    }))
    .filter((entry) => entry.deltas.length > 0);
});

const deltas = computed<FieldDelta[]>(() => {
  const { config, camera, profile, schema } = settings;
  if (props.level !== "camera" || !config || !camera) return [];
  return profile
    ? getProfileSectionDeltas(config, camera, profile, props.section)
    : getCameraSectionDeltas(config, camera, props.section, schema);
});

const kind = computed(() =>
  props.level === "global"
    ? "cameras"
    : settings.profile
      ? "profile"
      : "global",
);
const profileName = computed(() =>
  settings.profile ? settings.profileLabel(settings.profile) : "",
);

const label = computed(() => {
  if (kind.value === "cameras") {
    return t("button.overriddenInCameras.label", {
      count: cameras.value.length,
    });
  }
  return t(
    kind.value === "profile"
      ? "button.overriddenBaseConfig"
      : "button.overriddenGlobal",
  );
});
const heading = computed(() => {
  const count =
    kind.value === "cameras" ? cameras.value.length : deltas.value.length;
  if (kind.value === "cameras") {
    return t("button.overriddenInCameras.heading", { count });
  }
  const key =
    kind.value === "profile"
      ? "button.overriddenBaseConfig"
      : "button.overriddenGlobal";
  return t(count > 0 ? `${key}Heading` : `${key}NoDeltas`, {
    count,
    profile: profileName.value,
  });
});

const fieldName = (path: string) => {
  void i18nVersion.value;
  return overrideFieldLabel(props.section, path);
};

/** One line for the camera itself and one for each profile that differs. */
function lines(entries: FieldDelta[]) {
  const sources = [...new Set(entries.map((entry) => entry.profileName))];
  return sources.map((profile) => {
    const own = entries.filter((entry) => entry.profileName === profile);
    const names = own
      .slice(0, MAX_FIELDS)
      .map((entry) => fieldName(entry.fieldPath));
    if (own.length > MAX_FIELDS) {
      names.push(
        t("button.overriddenInCameras.othersField", {
          count: own.length - MAX_FIELDS,
        }),
      );
    }
    const fields = new Intl.ListFormat(i18next.language).format(names);
    return profile
      ? t("button.overriddenInCameras.profilePrefix", {
          profile: settings.profileLabel(profile),
          fields,
        })
      : fields;
  });
}

const cameraName = (name: string) =>
  settings.config?.cameras[name]?.friendly_name || name.replaceAll("_", " ");
const cameraLink = (name: string) =>
  settings.linkTo(CAMERA_PAGE_BY_SECTION[props.section] as SettingsPage, name);
</script>

<template>
  <PopoverMenu v-if="level === 'camera' || cameras.length > 0" width="320px">
    <template #trigger="{ popovertarget }">
      <button
        type="button"
        class="overrides-badge"
        :popovertarget="popovertarget"
        :style="
          settings.profile && level === 'camera'
            ? {
                '--tone': profileColor(settings.profile, settings.profileNames),
              }
            : undefined
        "
      >
        {{ label }}
        <ChevronDown :size="12" aria-hidden="true" />
      </button>
    </template>
    <div class="overrides-badge__body">
      <p>{{ heading }}</p>
      <ul v-if="kind !== 'cameras'">
        <li v-for="delta in deltas" :key="delta.fieldPath">
          {{ fieldName(delta.fieldPath) }}
        </li>
      </ul>
      <div v-for="entry in cameras" v-else :key="entry.camera">
        <RouterLink :to="cameraLink(entry.camera)">{{
          cameraName(entry.camera)
        }}</RouterLink>
        <p v-for="line in lines(entry.deltas)" :key="line">{{ line }}</p>
      </div>
    </div>
  </PopoverMenu>
</template>

<style scoped>
.overrides-badge {
  --tone: var(--accent);

  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid color-mix(in srgb, var(--tone) 60%, transparent);
  background: color-mix(in srgb, var(--tone) 12%, transparent);
  font-size: var(--text-sm);
  font-weight: 500;
  white-space: nowrap;
}

.overrides-badge__body {
  display: grid;
  gap: 10px;
  padding: 8px;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--text-secondary);

  ul {
    padding-inline-start: 16px;
    list-style: disc;
  }

  a {
    font-weight: 600;
    color: var(--text-primary);
    text-transform: capitalize;

    &:hover {
      text-decoration: underline;
    }
  }
}
</style>
