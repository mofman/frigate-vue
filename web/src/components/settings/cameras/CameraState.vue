<script setup lang="ts">
/** On and off for now, or disabled in the config file. */
import { computed } from "vue";
import { sendWs, useWsTopic } from "@/api/ws";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import type { CameraConfig } from "@/settings/configTypes";
import ChoiceInput from "../form/widgets/ChoiceInput.vue";

const props = defineProps<{ camera: CameraConfig; label: string }>();
const { t } = useT(["views/settings"]);
const settings = useSettings();
const TEXT = "cameraManagement.streams";

const live = useWsTopic<string>(() => `${props.camera.name}/enabled/state`);
const inConfig = computed(() => props.camera.enabled_in_config);
const status = computed(() => {
  if (!inConfig.value) return "disabled";
  return live.value === "OFF" ? "off" : "on";
});
const choices = computed(() =>
  (inConfig.value ? ["on", "off", "disabled"] : ["on", "disabled"]).map(
    (value) => ({ value, label: t(`${TEXT}.status.${value}`) }),
  ),
);

function change(next: string) {
  if (next === status.value) return;
  const send = (value: string) =>
    sendWs(`${props.camera.name}/enabled/set`, value);
  if (inConfig.value && next !== "disabled") {
    send(next === "on" ? "ON" : "OFF");
    return;
  }
  const enabled = next === "on";
  // stops right away, the file only counts from the next start
  if (!enabled) send("OFF");
  void settings.apply(
    {
      requires_restart: enabled ? 1 : 0,
      config_data: { cameras: { [props.camera.name]: { enabled } } },
    },
    t(`${TEXT}.${enabled ? "enableSuccess" : "disableSuccess"}`, {
      cameraName: props.label,
    }),
  );
}
</script>

<template>
  <ChoiceInput
    :label="`${t(`${TEXT}.label`)}: ${label}`"
    :model-value="status"
    :choices="choices"
    :disabled="settings.saving"
    @update:model-value="change"
  />
</template>
