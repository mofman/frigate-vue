<script setup lang="ts">
/** Adding, removing, ordering and switching cameras. */
import { computed, shallowRef } from "vue";
import { Copy, Pencil, Plus, Trash2 } from "@lucide/vue";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import type { CameraConfig } from "@/settings/configTypes";
import { isReplayCamera } from "@/settings/constants";
import { plainText } from "@/settings/plainText";
import CameraWizardDialog from "@/components/camera-wizard/CameraWizardDialog.vue";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import CameraDetailsDialog from "../cameras/CameraDetailsDialog.vue";
import CameraState from "../cameras/CameraState.vue";
import CloneCameraDialog from "../cameras/CloneCameraDialog.vue";
import DeleteCameraDialog from "../cameras/DeleteCameraDialog.vue";
import ChoiceInput from "../form/widgets/ChoiceInput.vue";
import PagePanel from "../PagePanel.vue";
import SettingRow from "../SettingRow.vue";
import SortableList from "../SortableList.vue";

const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const TEXT = "cameraManagement";

const labelOf = (camera: CameraConfig) =>
  camera.friendly_name || camera.name.replaceAll("_", " ");
const all = computed(() =>
  Object.values(settings.config?.cameras ?? {})
    .filter((camera) => !isReplayCamera(camera.name))
    .sort((a, b) => a.ui.order - b.ui.order),
);
const choices = computed(() =>
  all.value.map((camera) => ({ value: camera.name, label: labelOf(camera) })),
);
const disabled = computed(() =>
  all.value.filter((camera) => !camera.enabled_in_config),
);
/** the new order while it is being saved */
const pending = shallowRef<string[]>();
const order = computed(
  () =>
    pending.value ??
    all.value
      .filter((camera) => camera.enabled_in_config)
      .map((camera) => camera.name),
);
const cameraOf = (name: string) =>
  settings.config?.cameras[name] as CameraConfig;

async function reorder(names: string[]) {
  pending.value = names;
  await settings.apply(
    {
      requires_restart: 0,
      config_data: {
        cameras: Object.fromEntries(
          names.map((name, index) => [name, { ui: { order: index * 10 } }]),
        ),
      },
    },
    t(`${TEXT}.streams.saved`),
  );
  pending.value = undefined;
}

const wizard = shallowRef(false);
const cloning = shallowRef(false);
const deleting = shallowRef(false);
const editing = shallowRef(false);
const edited = shallowRef<string>();
function edit(name: string) {
  edited.value = name;
  editing.value = true;
}

// the running config keeps the old type until Frigate restarts
const savedTypes = shallowRef<Record<string, string>>({});
const typeOf = (camera: CameraConfig) =>
  savedTypes.value[camera.name] ?? (camera.type === "lpr" ? "lpr" : "normal");
async function setType(camera: CameraConfig, value: string) {
  const done = await settings.apply(
    {
      requires_restart: 1,
      config_data: {
        cameras: { [camera.name]: { type: value === "lpr" ? "lpr" : null } },
      },
    },
    t(`${TEXT}.cameraType.saveSuccess`, { cameraName: labelOf(camera) }),
  );
  if (done) savedTypes.value = { ...savedTypes.value, [camera.name]: value };
}

const pickedProfile = shallowRef<string>();
const profile = computed(() =>
  pickedProfile.value && settings.profileNames.includes(pickedProfile.value)
    ? pickedProfile.value
    : settings.profileNames[0],
);
const profileState = (camera: CameraConfig) => {
  const enabled = camera.profiles?.[profile.value]?.enabled;
  return enabled == null ? "inherit" : enabled ? "on" : "off";
};
const setProfileState = (camera: CameraConfig, value: string) =>
  settings.apply({
    requires_restart: 0,
    config_data: {
      cameras: {
        [camera.name]: {
          profiles: {
            [profile.value]: {
              enabled: value === "inherit" ? "" : value === "on",
            },
          },
        },
      },
    },
  });
</script>

<template>
  <PagePanel
    :title="t(`${TEXT}.title`)"
    :description="t(`${TEXT}.description`)"
  >
    <template #actions>
      <AppButton variant="primary" @click="wizard = true">
        <template #icon><Plus /></template>
        {{ t(`${TEXT}.addCamera`) }}
      </AppButton>
      <template v-if="all.length > 0">
        <AppButton @click="cloning = true">
          <template #icon><Copy /></template>
          {{ t(`${TEXT}.clone.button`) }}
        </AppButton>
        <AppButton variant="danger" @click="deleting = true">
          <template #icon><Trash2 /></template>
          {{ t(`${TEXT}.deleteCamera`) }}
        </AppButton>
      </template>
    </template>

    <SettingRow
      v-if="all.length > 0"
      :label="t(`${TEXT}.streams.label`)"
      :description="plainText(t(`${TEXT}.streams.description`))"
    >
      <SortableList
        :items="order"
        :handle-label="t(`${TEXT}.streams.reorderHandle`)"
        :disabled="settings.saving"
        @reorder="reorder"
      >
        <template #default="{ item }">
          <div class="cameras-page__camera">
            <span>{{ labelOf(cameraOf(item)) }}</span>
            <IconButton
              size="sm"
              :label="t(`${TEXT}.streams.details.edit`)"
              @click="edit(item)"
              ><Pencil
            /></IconButton>
            <CameraState
              :camera="cameraOf(item)"
              :label="labelOf(cameraOf(item))"
            />
          </div>
        </template>
      </SortableList>
      <template v-if="disabled.length > 0">
        <h3>{{ t(`${TEXT}.streams.disabledSubheading`) }}</h3>
        <ul class="cameras-page__list">
          <li
            v-for="camera in disabled"
            :key="camera.name"
            class="cameras-page__camera"
          >
            <span>{{ labelOf(camera) }}</span>
            <IconButton
              size="sm"
              :label="t(`${TEXT}.streams.details.edit`)"
              @click="edit(camera.name)"
              ><Pencil
            /></IconButton>
            <CameraState :camera="camera" :label="labelOf(camera)" />
          </li>
        </ul>
      </template>
    </SettingRow>

    <SettingRow
      v-if="profile && order.length > 0"
      :label="t(`${TEXT}.profiles.title`)"
      :description="t(`${TEXT}.profiles.description`)"
    >
      <ChoiceInput
        :label="t(`${TEXT}.profiles.selectLabel`)"
        :model-value="profile"
        :choices="
          settings.profileNames.map((name) => ({
            value: name,
            label: settings.profileLabel(name),
          }))
        "
        @update:model-value="pickedProfile = $event"
      />
      <ul class="cameras-page__list">
        <li v-for="name in order" :key="name" class="cameras-page__camera">
          <span>{{ labelOf(cameraOf(name)) }}</span>
          <ChoiceInput
            :label="`${settings.profileLabel(profile)}: ${labelOf(cameraOf(name))}`"
            :model-value="profileState(cameraOf(name))"
            :choices="
              ['inherit', 'on', 'off'].map((value) => ({
                value,
                label: t(`${TEXT}.profiles.${value}`),
              }))
            "
            :disabled="settings.saving"
            @update:model-value="setProfileState(cameraOf(name), $event)"
          />
        </li>
      </ul>
    </SettingRow>

    <SettingRow
      v-if="settings.config?.lpr?.enabled && all.length > 0"
      :label="t(`${TEXT}.cameraType.label`)"
      :description="t(`${TEXT}.cameraType.description`)"
      docs="/configuration/license_plate_recognition#dedicated-lpr-cameras"
    >
      <ul class="cameras-page__list">
        <li
          v-for="camera in all"
          :key="camera.name"
          class="cameras-page__camera"
        >
          <span>{{ labelOf(camera) }}</span>
          <ChoiceInput
            :label="`${t(`${TEXT}.cameraType.label`)}: ${labelOf(camera)}`"
            :model-value="typeOf(camera)"
            :choices="[
              { value: 'normal', label: t(`${TEXT}.cameraType.normal`) },
              { value: 'lpr', label: t(`${TEXT}.cameraType.dedicatedLpr`) },
            ]"
            :disabled="settings.saving"
            @update:model-value="setType(camera, $event)"
          />
        </li>
      </ul>
    </SettingRow>

    <CameraWizardDialog v-model:open="wizard" />
    <CameraDetailsDialog
      v-model:open="editing"
      :camera="edited ? cameraOf(edited) : undefined"
    />
    <CloneCameraDialog v-model:open="cloning" :cameras="choices" />
    <DeleteCameraDialog v-model:open="deleting" :cameras="choices" />
  </PagePanel>
</template>

<style scoped>
.cameras-page__camera {
  display: flex;
  align-items: center;
  gap: 6px;

  > span {
    flex: 1;
    min-inline-size: 0;
    overflow-wrap: anywhere;
    font-size: var(--text-md);
    text-transform: capitalize;
  }

  .control {
    inline-size: 8.5rem;
  }
}

.cameras-page__list {
  display: grid;
  gap: 8px;
  margin-block-start: 8px;
}

h3 {
  margin-block-start: 16px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text-tertiary);
}
</style>
