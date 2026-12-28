<script setup lang="ts">
/**
 * Email and cameras for push notifications. Turning on single cameras edits
 * those cameras' own sections, which are saved along with this one.
 */
import { computed } from "vue";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { draftKey, isEdited, resolveSectionForm } from "@/settings/sectionForm";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import DeviceRegistration from "../../notifications/DeviceRegistration.vue";
import { setFieldValue, useFormContext } from "../context";

const { t } = useT(["views/settings", "components/filter"]);
const form = useFormContext();
const settings = useSettings();

const keyFor = (cameraName: string) =>
  draftKey({ section: "notifications", cameraName });
const all = computed(() => form.value.data.enabled === true);
/** as edited, or as the running config has it */
const isOn = (camera: string) =>
  (settings.drafts.get(keyFor(camera))?.data.enabled ??
    settings.config?.cameras[camera]?.notifications.enabled) === true;

function setCamera(cameraName: string, enabled: boolean) {
  const { config, schema } = settings;
  if (!config || !schema) return;
  const camera = resolveSectionForm(
    { section: "notifications", cameraName },
    config,
    schema,
  );
  if (!camera) return;
  const data = { ...camera.baseline, enabled };
  if (isEdited(camera, data)) {
    settings.drafts.set(camera.key, { data, invalid: false });
  } else {
    settings.drafts.delete(camera.key);
  }
}

function toggleAll(on: boolean) {
  for (const { name } of settings.cameras) setCamera(name, on);
  setFieldValue(form.value, ["enabled"], on);
}

function toggle(name: string, on: boolean) {
  // from all cameras to only this one, as the switches show it
  const selected = settings.cameras
    .map((camera) => camera.name)
    .filter((camera) => (camera === name ? on : !all.value && isOn(camera)));
  for (const camera of settings.cameras) {
    setCamera(camera.name, selected.includes(camera.name));
  }
  if (all.value) setFieldValue(form.value, ["enabled"], false);
}

const setEmail = (event: Event) =>
  setFieldValue(
    form.value,
    ["email"],
    (event.target as HTMLInputElement).value.trim() || null,
  );
</script>

<template>
  <div v-if="form.level === 'global'" class="notification-settings">
    <div class="notification-settings__row">
      <div>
        <label for="notification-email">{{
          t("notification.email.title")
        }}</label>
        <p>{{ t("notification.email.desc") }}</p>
      </div>
      <input
        id="notification-email"
        class="control"
        type="email"
        autocomplete="email"
        :value="form.data.email ?? ''"
        :placeholder="t('notification.email.placeholder')"
        :disabled="form.disabled"
        @input="setEmail"
      />
    </div>
    <div class="notification-settings__row">
      <div>
        <strong>{{ t("notification.cameras.title") }}</strong>
        <p>{{ t("notification.cameras.desc") }}</p>
      </div>
      <p v-if="settings.cameras.length === 0">
        {{ t("notification.cameras.noCameras") }}
      </p>
      <div v-else class="notification-settings__cameras">
        <ToggleSwitch
          :label="t('components/filter:cameras.all.title')"
          :model-value="all"
          :disabled="form.disabled"
          @update:model-value="toggleAll"
        />
        <ToggleSwitch
          v-for="camera in settings.cameras"
          :key="camera.name"
          :label="camera.friendly_name || camera.name.replaceAll('_', ' ')"
          :model-value="!all && isOn(camera.name)"
          :disabled="form.disabled"
          @update:model-value="toggle(camera.name, $event)"
        />
      </div>
    </div>
    <DeviceRegistration />
  </div>
</template>

<style scoped>
.notification-settings {
  display: grid;
  gap: 22px;
}

.notification-settings__row {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  gap: 8px 32px;

  label,
  strong {
    font-size: var(--text-base);
    font-weight: 500;
  }

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }

  .control,
  .notification-settings__cameras {
    max-inline-size: 24rem;
  }

  @container form (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.notification-settings__cameras {
  padding: 4px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-base);
}
</style>
