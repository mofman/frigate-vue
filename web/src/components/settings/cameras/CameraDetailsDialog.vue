<script setup lang="ts">
/** Name, web page and visibility of a camera. */
import { computed, shallowRef, useId, watch } from "vue";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import type { CameraConfig } from "@/settings/configTypes";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";

const props = defineProps<{ camera?: CameraConfig }>();
const open = defineModel<boolean>("open", { required: true });
const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const saving = computed(() => settings.saving);
const formId = useId();
const TEXT = "cameraManagement.streams.details";

const name = shallowRef("");
const url = shallowRef("");
const dashboard = shallowRef(true);
const review = shallowRef(true);
watch(open, (value) => {
  if (!value) return;
  name.value = props.camera?.friendly_name ?? "";
  url.value = props.camera?.webui_url ?? "";
  dashboard.value = props.camera?.ui.dashboard ?? true;
  review.value = props.camera?.ui.review ?? true;
});

const urlProblem = computed(() =>
  url.value.trim() && !URL.canParse(url.value.trim())
    ? t(`${TEXT}.webuiUrlInvalid`)
    : undefined,
);

/** Only what was changed goes into the file. */
async function save() {
  const { camera } = props;
  if (!camera || urlProblem.value) return;
  const changes: Record<string, unknown> = {};
  const friendlyName = name.value.trim() || null;
  const webuiUrl = url.value.trim() || null;
  if (friendlyName !== (camera.friendly_name || null)) {
    changes.friendly_name = friendlyName;
  }
  if (webuiUrl !== (camera.webui_url || null)) changes.webui_url = webuiUrl;
  const ui: Record<string, boolean> = {};
  if (dashboard.value !== (camera.ui.dashboard ?? true)) {
    ui.dashboard = dashboard.value;
  }
  if (review.value !== (camera.ui.review ?? true)) ui.review = review.value;
  if (Object.keys(ui).length > 0) changes.ui = ui;

  const done =
    Object.keys(changes).length === 0 ||
    (await settings.apply(
      {
        requires_restart: 0,
        config_data: { cameras: { [camera.name]: changes } },
      },
      t("common:toast.save.success"),
    ));
  if (done) open.value = false;
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t(`${TEXT}.title`)">
    <form :id="formId" class="camera-details" @submit.prevent="save">
      <TextField
        v-model="name"
        :label="t(`${TEXT}.friendlyNameLabel`)"
        :hint="t(`${TEXT}.friendlyNameHelp`)"
        :placeholder="camera?.name"
      />
      <TextField
        v-model="url"
        :label="t(`${TEXT}.webuiUrlLabel`)"
        :hint="t(`${TEXT}.webuiUrlHelp`)"
        :error="urlProblem"
        placeholder="http://192.168.1.10"
      />
      <div>
        <ToggleSwitch
          v-model="dashboard"
          :label="t(`${TEXT}.dashboardLabel`)"
        />
        <p>{{ t(`${TEXT}.dashboardHelp`) }}</p>
      </div>
      <div>
        <ToggleSwitch v-model="review" :label="t(`${TEXT}.reviewLabel`)" />
        <p>{{ t(`${TEXT}.reviewHelp`) }}</p>
      </div>
    </form>
    <template #actions>
      <AppButton @click="open = false">{{
        t("common:button.cancel")
      }}</AppButton>
      <AppButton
        type="submit"
        variant="primary"
        :form="formId"
        :disabled="saving"
        >{{ t("common:button.save") }}</AppButton
      >
    </template>
  </AppDialog>
</template>

<style scoped>
.camera-details {
  display: grid;
  gap: 16px;

  .toggle {
    margin-inline: -10px;
  }

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }
}
</style>
