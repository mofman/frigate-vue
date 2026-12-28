<script setup lang="ts">
/**
 * Motion settings beside the camera's picture. Every change is applied to the
 * running camera at once and written to the file by Save.
 */
import { computed, watch } from "vue";
import { sendWs } from "@/api/ws";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import type { JsonObject } from "@/settings/formTypes";
import {
  isEdited,
  pendingChanges,
  resolveSectionForm,
} from "@/settings/sectionForm";
import CameraStill from "@/components/player/CameraStill.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import PagePanel from "../PagePanel.vue";
import SaveBar from "../SaveBar.vue";

const { t } = useT(["views/settings"]);
const settings = useSettings();
const TEXT = "motionDetectionTuner";
const SLIDERS = [
  { field: "threshold", text: "Threshold", max: 80 },
  { field: "contour_area", text: "contourArea", max: 100 },
] as const;

const form = computed(() => {
  const { config, schema, camera } = settings;
  if (!config || !schema || !camera) return undefined;
  return resolveSectionForm(
    { section: "motion", cameraName: camera },
    config,
    schema,
  );
});
const draft = computed(() => form.value && settings.drafts.get(form.value.key));
const data = computed(
  () => (draft.value?.data ?? form.value?.baseline ?? {}) as JsonObject,
);

function update(field: string, value: number | boolean) {
  if (!form.value) return;
  const next = { ...data.value, [field]: value };
  if (isEdited(form.value, next)) {
    settings.drafts.set(form.value.key, {
      data: next,
      invalid: draft.value?.invalid ?? false,
    });
  } else {
    settings.drafts.delete(form.value.key);
  }
}

// also covers undo, which puts the camera back the way it was
const TOPICS = {
  threshold: "motion_threshold",
  contour_area: "motion_contour_area",
  improve_contrast: "improve_contrast",
};
watch(
  () => ({ camera: settings.camera, data: data.value }),
  (now, before) => {
    if (now.camera !== before.camera) return;
    for (const [field, topic] of Object.entries(TOPICS)) {
      const value = now.data[field];
      if (value === before.data[field] || value === undefined) continue;
      sendWs(
        `${now.camera}/${topic}/set`,
        typeof value === "boolean" ? (value ? "ON" : "OFF") : value,
      );
    }
  },
);

const aspectRatio = computed(() => {
  const detect = settings.cameraConfig?.detect;
  return detect ? `${detect.width} / ${detect.height}` : "16 / 9";
});
const plain = (key: string) => t(key).replace(/<[^>]+>/g, "");
</script>

<template>
  <PagePanel
    :title="t(`${TEXT}.title`)"
    :description="t(`${TEXT}.desc.title`)"
    docs="/configuration/motion_detection"
  >
    <div class="motion-tuner">
      <div class="motion-tuner__image" :style="{ aspectRatio }">
        <CameraStill
          v-if="settings.camera"
          :camera="settings.camera"
          :height="720"
          :interval="500"
          query="motion=1"
        />
      </div>
      <div class="motion-tuner__controls">
        <div v-for="slider in SLIDERS" :key="slider.field">
          <label :for="`motion-${slider.field}`">
            {{ t(`${TEXT}.${slider.text}.title`) }}
            <output>{{ data[slider.field] }}</output>
          </label>
          <p>{{ plain(`${TEXT}.${slider.text}.desc`) }}</p>
          <input
            :id="`motion-${slider.field}`"
            type="range"
            min="5"
            :max="slider.max"
            :value="data[slider.field]"
            :disabled="settings.saving"
            @input="
              update(
                slider.field,
                Number(($event.target as HTMLInputElement).value),
              )
            "
          />
        </div>
        <div>
          <ToggleSwitch
            class="motion-tuner__switch"
            :label="t(`${TEXT}.improveContrast.title`)"
            :model-value="data.improve_contrast === true"
            :disabled="settings.saving"
            @update:model-value="update('improve_contrast', $event)"
          />
          <p>{{ plain(`${TEXT}.improveContrast.desc`) }}</p>
        </div>
      </div>
    </div>
    <SaveBar
      :dirty="!!draft"
      :saving="settings.saving"
      :changes="form && draft ? pendingChanges(form, draft.data) : []"
      @save="form && settings.save([form.key])"
      @undo="form && settings.drafts.delete(form.key)"
    />
  </PagePanel>
</template>

<style scoped>
.motion-tuner {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 3fr);
  gap: 24px;
  align-items: start;

  @container page-panel (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.motion-tuner__image {
  position: relative;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--bg-deep);
}

.motion-tuner__controls {
  display: grid;
  gap: 20px;

  label {
    font-size: var(--text-base);
    font-weight: 500;
  }

  label:has(output) {
    display: flex;
    justify-content: space-between;
  }

  output {
    font-variant-numeric: tabular-nums;
    color: var(--accent-text);
  }

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }

  [type="range"] {
    inline-size: 100%;
    min-block-size: 32px;
    accent-color: var(--accent-strong);
  }
}

.motion-tuner__switch {
  margin-inline: -10px;
}
</style>
