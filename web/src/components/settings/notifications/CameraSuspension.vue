<script setup lang="ts">
/** Whether a camera sends notifications right now, and pausing them. */
import { computed, shallowRef, watch } from "vue";
import { ChevronDown } from "@lucide/vue";
import { sendWs, useWsTopic } from "@/api/ws";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import type { CameraConfig } from "@/settings/configTypes";
import { formatDateTime } from "@/utils/time";
import { fromZonedInput, toZonedInput } from "@/utils/zonedTime";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import StatusDot from "@/components/ui/StatusDot.vue";

const props = defineProps<{ camera: CameraConfig }>();
const { t } = useT(["views/settings", "common"]);
const settings = useSettings();

const HOUR_MS = 3_600_000;
const CHOICES = [
  { minutes: 5, text: "5minutes" },
  { minutes: 10, text: "10minutes" },
  { minutes: 30, text: "30minutes" },
  { minutes: 60, text: "1hour" },
  { minutes: 720, text: "12hours" },
  { minutes: 1440, text: "24hours" },
];

const topic = (name: string) => `${props.camera.name}/notifications/${name}`;
const state = useWsTopic<string>(() => topic("state"));
const until = useWsTopic<string | number>(() => topic("suspended"));
const timezone = computed(() => settings.config?.ui.timezone ?? undefined);

const suspendedUntil = computed(() => Number(until.value ?? 0));
const suspended = computed(
  () => suspendedUntil.value > 0 || state.value === "OFF",
);
const statusText = computed(() => {
  if (!suspended.value) return t("notification.active");
  const time =
    suspendedUntil.value > 0
      ? t("common:time.untilForTime", {
          time: formatDateTime(suspendedUntil.value, {
            timezone: timezone.value,
          }),
        })
      : t("common:time.untilForRestart");
  return t("notification.suspended", { time });
});

const suspend = (minutes: number) => sendWs(topic("suspend"), minutes);
function resume() {
  sendWs(topic("set"), "ON");
  suspend(0);
}

const choosing = shallowRef(false);
const text = shallowRef("");
const invalid = shallowRef(false);
watch(choosing, (open) => {
  if (!open) return;
  invalid.value = false;
  text.value = toZonedInput(Date.now() + HOUR_MS, timezone.value);
});
function suspendUntil() {
  const left = fromZonedInput(text.value, timezone.value) - Date.now();
  invalid.value = !(left > 0);
  if (invalid.value) return;
  suspend(Math.ceil(left / 60_000));
  choosing.value = false;
}
</script>

<template>
  <div class="camera-suspension">
    <StatusDot :state="suspended ? 'offline' : 'live'" />
    <div>
      <strong>{{
        camera.friendly_name || camera.name.replaceAll("_", " ")
      }}</strong>
      <p>{{ statusText }}</p>
    </div>
    <AppButton v-if="suspended" size="sm" @click="resume">{{
      t("notification.cancelSuspension")
    }}</AppButton>
    <PopoverMenu v-else>
      <template #trigger="{ popovertarget }">
        <AppButton size="sm" :popovertarget="popovertarget">
          {{ t("notification.suspendTime.suspend") }}
          <ChevronDown :size="12" />
        </AppButton>
      </template>
      <template #default="{ close }">
        <MenuItem
          v-for="choice in CHOICES"
          :key="choice.minutes"
          @click="(suspend(choice.minutes), close())"
          >{{ t(`notification.suspendTime.${choice.text}`) }}</MenuItem
        >
        <MenuItem @click="(sendWs(topic('set'), 'OFF'), close())">{{
          t("notification.suspendTime.untilRestart")
        }}</MenuItem>
        <MenuItem @click="((choosing = true), close())">{{
          t("notification.suspendTime.custom")
        }}</MenuItem>
      </template>
    </PopoverMenu>
    <AppDialog
      v-model:open="choosing"
      :title="t('notification.customSuspension.title')"
    >
      <p>{{ t("notification.customSuspension.description") }}</p>
      <label>
        {{ t("notification.customSuspension.untilLabel") }}
        <input v-model="text" class="control" type="datetime-local" />
      </label>
      <p v-if="invalid" role="alert">
        {{ t("notification.customSuspension.invalidTime") }}
      </p>
      <template #actions>
        <AppButton @click="choosing = false">{{
          t("common:button.cancel")
        }}</AppButton>
        <AppButton variant="primary" @click="suspendUntil">{{
          t("notification.suspendTime.suspend")
        }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<style scoped>
.camera-suspension {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 10px 14px;

  strong {
    font-size: var(--text-md);
    font-weight: 500;
    text-transform: capitalize;
  }

  p {
    font-size: var(--text-sm);
    color: var(--text-tertiary);

    &[role="alert"] {
      color: var(--danger);
    }
  }

  label {
    display: grid;
    gap: 6px;
    font-size: var(--text-md);
  }
}
</style>
