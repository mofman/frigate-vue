<script setup lang="ts">
/** Page for one config section, for all cameras or for the chosen one. */
import { computed, shallowRef } from "vue";
import { i18next, i18nVersion } from "@/i18n";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { sanitizeSectionData } from "@/settings/configDiff";
import { fieldLabel, labelName } from "@/settings/fieldText";
import type { ConfigSectionData } from "@/settings/formTypes";
import { getConfigOverride } from "@/settings/overrides";
import { resolveMessageKey } from "@/settings/runtimeOverrides";
import {
  differsFromDefaults,
  isEdited,
  parseDraftKey,
  pendingChanges,
  resolveSectionForm,
  sectionOverrides,
} from "@/settings/sectionForm";
import type {
  ConditionalMessage,
  MessageConditionContext,
} from "@/settings/sections/types";
import { buildFormUi } from "@/settings/uiSchema";
import { validateForm } from "@/settings/validate";
import { getSectionValidation } from "@/settings/validation";
import AppButton from "@/components/ui/AppButton.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import LoadingSpinner from "@/components/ui/LoadingSpinner.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import DocsLink from "../DocsLink.vue";
import type { FormContext } from "../form/context";
import MessageBox from "../form/MessageBox.vue";
import SchemaForm from "../form/SchemaForm.vue";
import OverridesBadge from "../OverridesBadge.vue";
import SaveBar from "../SaveBar.vue";

const props = defineProps<{
  section: string;
  level: "global" | "camera";
  /** edits this page makes in other sections, saved and undone with it */
  alsoSaves?: (draftKey: string) => boolean;
}>();
const { t } = useT(["views/settings", "common"]);
const settings = useSettings();

const profileName = computed(() =>
  props.level === "camera" ? settings.profile : undefined,
);
const form = computed(() => {
  const { config, schema, camera } = settings;
  if (!config || !schema || (props.level === "camera" && !camera)) {
    return undefined;
  }
  return resolveSectionForm(
    {
      section: props.section,
      cameraName: props.level === "camera" ? camera : undefined,
      profileName: profileName.value,
    },
    config,
    schema,
  );
});
const ui = computed(
  () =>
    form.value &&
    buildFormUi(
      form.value.schema,
      form.value.sectionConfig,
      form.value.hiddenFields,
    ),
);

const draft = computed(() =>
  form.value ? settings.drafts.get(form.value.key) : undefined,
);
const pageDrafts = computed(() =>
  [...settings.drafts.keys()].filter(
    (key) => key === form.value?.key || props.alsoSaves?.(key),
  ),
);
const pageChanges = computed(() => {
  const { config, schema } = settings;
  if (!config || !schema) return [];
  return pageDrafts.value.flatMap((key) => {
    const target = resolveSectionForm(parseDraftKey(key), config, schema);
    const edited = settings.drafts.get(key);
    return target && edited ? pendingChanges(target, edited.data) : [];
  });
});
function undo() {
  for (const key of pageDrafts.value) settings.drafts.delete(key);
}
const data = computed(() => draft.value?.data ?? form.value?.baseline ?? {});

function validate(value: ConfigSectionData) {
  if (!ui.value) return {};
  void i18nVersion.value;
  const custom = getSectionValidation({
    sectionPath: props.section,
    level: props.level,
    t: i18next.t,
  });
  return validateForm(
    ui.value.schema,
    value,
    (keyword, params) =>
      i18next.exists(keyword, { ns: "config/validation" })
        ? (i18next.t(keyword, { ns: "config/validation", ...params }) as string)
        : undefined,
    custom,
  );
}
const errors = computed(() => validate(data.value));

function update(next: Record<string, unknown>) {
  if (!form.value) return;
  const clean = sanitizeSectionData(
    next as ConfigSectionData,
    form.value.hiddenFields,
  );
  // back at the start, or only different in ways that would not be saved
  if (!isEdited(form.value, clean) || !sectionOverrides(form.value, clean)) {
    settings.drafts.delete(form.value.key);
    return;
  }
  settings.drafts.set(form.value.key, {
    data: clean,
    invalid: Object.keys(validate(clean)).length > 0,
  });
}

const messageContext = computed<MessageConditionContext | undefined>(
  () =>
    form.value &&
    settings.config && {
      fullConfig: settings.config,
      fullCameraConfig: form.value.cameraConfig,
      level: props.level,
      cameraName: form.value.cameraName,
      profileName: profileName.value,
      formData: data.value,
    },
);
function active<T extends ConditionalMessage>(messages: T[] | undefined): T[] {
  const context = messageContext.value;
  if (!context) return [];
  return (messages ?? [])
    .filter((message) => message.condition(context))
    .map((message) => ({
      ...message,
      messageKey: resolveMessageKey(message, context),
    }));
}
const banners = computed(() => active(form.value?.sectionConfig.messages));

const context = computed<FormContext | undefined>(
  () =>
    form.value &&
    settings.config && {
      section: props.section,
      level: props.level,
      cameraName: form.value.cameraName,
      profileName: profileName.value,
      config: settings.config,
      cameraConfig: form.value.cameraConfig,
      sectionConfig: form.value.sectionConfig,
      data: data.value,
      baseline: form.value.baseline,
      hiddenFields: form.value.hiddenFields,
      errors: errors.value,
      messages: active(form.value.sectionConfig.fieldMessages),
      disabled: settings.saving,
      update,
    },
);

const problem = computed(() => {
  const [first] = Object.entries(errors.value);
  if (!first || !draft.value || !context.value) return undefined;
  const path = first[0].split("/").filter(Boolean);
  const name = path.length > 0 ? fieldLabel(path, {}, context.value) : "";
  return [name, first[1][0]].filter(Boolean).join(": ");
});

// --- heading ---------------------------------------------------------------
const namespace = computed(() =>
  props.level === "camera" ? "config/cameras" : "config/global",
);
const text = (suffix: string) => {
  void i18nVersion.value;
  const key = `${props.section}.${suffix}`;
  return i18next.exists(key, { ns: namespace.value })
    ? t(`${namespace.value}:${key}`)
    : undefined;
};
const title = computed(() => text("label") ?? labelName(props.section));

// these have no global counterpart to compare with
const comparable = computed(
  () => props.section !== "mqtt" && props.section !== "onvif",
);
const isOverridden = computed(() => {
  const { config, camera, schema } = settings;
  if (props.level !== "camera" || !camera) return false;
  return getConfigOverride({
    config,
    cameraName: camera,
    sectionPath: props.section,
    compareFields: form.value?.sectionConfig.overrideFields,
    schema,
  }).isOverridden;
});
const profileOverrides = computed(() => {
  const profile = profileName.value;
  const stored = profile && settings.cameraConfig?.profiles?.[profile];
  return !!stored && !!stored[props.section as keyof typeof stored];
});
const showBadge = computed(
  () =>
    comparable.value &&
    (props.level === "global" ||
      (profileName.value ? profileOverrides.value : isOverridden.value)),
);

// --- reset -----------------------------------------------------------------
const resetKind = computed(() => {
  if (!form.value) return undefined;
  if (profileName.value) return profileOverrides.value ? "profile" : undefined;
  if (form.value.sectionConfig.hideReset) return undefined;
  if (props.level === "camera")
    return isOverridden.value ? "global" : undefined;
  return differsFromDefaults(form.value) ? "default" : undefined;
});
const confirming = shallowRef(false);
const resetText = computed(() => {
  if (resetKind.value === "profile") {
    return {
      button: t("profiles.removeOverride"),
      title: t("profiles.deleteSection"),
      text: t("profiles.deleteSectionConfirm", {
        section: title.value,
        profile: settings.profileLabel(profileName.value ?? ""),
        camera: settings.camera,
      }),
      confirm: t("common:button.delete"),
    };
  }
  const toDefault = resetKind.value === "default";
  const button = t(
    toDefault ? "common:button.resetToDefault" : "common:button.resetToGlobal",
  );
  return {
    button,
    title: t("confirmReset"),
    text: t(
      toDefault ? "resetToDefaultDescription" : "resetToGlobalDescription",
    ),
    confirm: button,
  };
});

async function reset() {
  if (!form.value) return;
  const profile = profileName.value;
  const { section, cameraName } = form.value;
  const done =
    profile && cameraName
      ? await settings.apply(
          {
            requires_restart: 0,
            config_data: {
              cameras: {
                [cameraName]: { profiles: { [profile]: { [section]: "" } } },
              },
            },
          },
          t("profiles.deleteSectionSuccess", {
            section: title.value,
            profile: settings.profileLabel(profile),
          }),
        )
      : await settings.reset(form.value);
  confirming.value = false;
  if (done && profile) settings.selectProfile(undefined);
}
</script>

<template>
  <EmptyState
    v-if="level === 'camera' && settings.config && !settings.camera"
    :title="t('configForm.camera.noCameras')"
  />
  <LoadingSpinner v-else-if="!form || !ui || !context" />
  <article v-else class="section-page">
    <header class="section-page__header">
      <div>
        <h2>{{ title }}</h2>
        <p v-if="text('description')">{{ text("description") }}</p>
        <DocsLink
          v-if="form.sectionConfig.sectionDocs"
          :path="form.sectionConfig.sectionDocs"
        />
      </div>
      <div class="section-page__badges">
        <OverridesBadge v-if="showBadge" :section="section" :level="level" />
        <span v-if="pageDrafts.length > 0" class="section-page__modified">{{
          t("common:button.modified")
        }}</span>
      </div>
    </header>

    <MessageBox
      v-for="message in banners"
      :key="message.key"
      :severity="message.severity"
      :docs="message.docLink"
    >
      {{ t(message.messageKey, message.values) }}
    </MessageBox>

    <SchemaForm
      :key="form.key"
      :schema="ui.schema"
      :ui="ui.uiSchema"
      :context="context"
    />

    <SaveBar
      :dirty="pageDrafts.length > 0"
      :saving="settings.saving"
      :problem="problem"
      :changes="pageChanges"
      @undo="undo"
      @save="settings.save(pageDrafts)"
    >
      <AppButton
        v-if="resetKind"
        :disabled="settings.saving"
        @click="confirming = true"
        >{{ resetText.button }}</AppButton
      >
    </SaveBar>

    <ConfirmDialog
      v-model:open="confirming"
      :title="resetText.title"
      :text="resetText.text"
      :confirm-label="resetText.confirm"
      :busy="settings.saving"
      @confirm="reset"
    />
  </article>
</template>

<style scoped>
.section-page {
  display: grid;
  gap: 18px;
  max-inline-size: 1000px;
}

.section-page__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px 24px;

  > div:first-child {
    display: grid;
    gap: 6px;
    flex: 1 1 320px;
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  p {
    max-inline-size: 70ch;
    font-size: var(--text-md);
    line-height: 1.5;
    color: var(--text-secondary);
  }
}

.section-page__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.section-page__modified {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--warning-surface);
  color: var(--warning);
  font-size: var(--text-sm);
  font-weight: 500;
}
</style>
