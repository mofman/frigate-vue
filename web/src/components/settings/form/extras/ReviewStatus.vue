<script setup lang="ts">
/**
 * Review extras of a camera: switches that apply right away until Frigate
 * restarts, and the zones that decide between alert and detection.
 */
import { computed, shallowRef, watch } from "vue";
import { get } from "lodash-es";
import { i18next } from "@/i18n";
import { sendWs, useWsTopic } from "@/api/ws";
import { useT } from "@/composables/useT";
import { labelName } from "@/settings/fieldText";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import DocsLink from "../../DocsLink.vue";
import { setFieldValue, useFormContext } from "../context";

const { t } = useT(["views/settings", "common", "objects", "audio"]);
const form = useFormContext();
const camera = computed(() => form.value.cameraConfig);
const name = computed(() => form.value.cameraName ?? "");

const useSwitch = (topic: string) => {
  const state = useWsTopic<string>(() => `${name.value}/${topic}/state`);
  return computed({
    get: () => state.value === "ON",
    set: (on) => sendWs(`${name.value}/${topic}/set`, on ? "ON" : "OFF"),
  });
};
const alerts = useSwitch("review_alerts");
const detections = useSwitch("review_detections");
const objectDescriptions = useSwitch("object_descriptions");
const reviewDescriptions = useSwitch("review_descriptions");

// turning descriptions on in the config should not leave the live state off
watch(
  () => camera.value?.review?.genai?.enabled_in_config,
  (now, before) => {
    if (before === false && now) reviewDescriptions.value = true;
  },
);

// --- zones -----------------------------------------------------------------
type Kind = "alerts" | "detections";
const TEXT = "cameraReview.reviewClassification";
const zones = computed(() =>
  Object.entries(camera.value?.zones ?? {}).map(([id, zone]) => ({
    id,
    label: zone.friendly_name || id.replaceAll("_", " "),
  })),
);
const picked = (kind: Kind) =>
  (get(form.value.data, [kind, "required_zones"]) ?? []) as string[];
const save = (kind: Kind, value: string[]) =>
  setFieldValue(form.value, [kind, "required_zones"], value);
const toggle = (kind: Kind, zone: string, on: boolean) =>
  save(
    kind,
    on ? [...picked(kind), zone] : picked(kind).filter((item) => item !== zone),
  );

const limitDetections = shallowRef(picked("detections").length > 0);
watch(
  () => picked("detections").length,
  (count) => {
    if (count > 0) limitDetections.value = true;
  },
);
function setLimit(on: boolean) {
  limitDetections.value = on;
  if (!on) save("detections", []);
}

const list = (items: string[]) =>
  new Intl.ListFormat(i18next.language).format(items);
function summary(kind: Kind): string {
  const audio = camera.value?.audio?.listen ?? [];
  const labels = list(
    (camera.value?.review?.[kind].labels ?? []).map((label) =>
      labelName(label, audio.includes(label) ? "audio" : "object"),
    ),
  );
  const zone = list(
    picked(kind).map(
      (id) => zones.value.find((item) => item.id === id)?.label ?? id,
    ),
  );
  const values = {
    alertsLabels: labels,
    detectionsLabels: labels,
    zone,
    cameraName: camera.value?.friendly_name || name.value,
  };
  if (kind === "alerts") {
    return t(
      `${TEXT}.${zone ? "zoneObjectAlertsTips" : "objectAlertsTips"}`,
      values,
    );
  }
  return t(
    `${TEXT}.${zone ? "zoneObjectDetectionsTips.notSelectDetections" : "objectDetectionsTips"}`,
    values,
  );
}
</script>

<template>
  <div v-if="form.level === 'camera'" class="review-status">
    <section>
      <h3>{{ t("cameraReview.title") }}</h3>
      <ToggleSwitch v-model="alerts" :label="t('cameraReview.review.alerts')" />
      <ToggleSwitch
        v-model="detections"
        :label="t('cameraReview.review.detections')"
      />
      <p>{{ t("cameraReview.review.desc") }}</p>
      <template v-if="camera?.objects?.genai?.enabled_in_config">
        <ToggleSwitch
          v-model="objectDescriptions"
          :label="t('cameraReview.object_descriptions.title')"
        />
        <p>{{ t("cameraReview.object_descriptions.desc") }}</p>
      </template>
      <template v-if="camera?.review?.genai?.enabled_in_config">
        <ToggleSwitch
          v-model="reviewDescriptions"
          :label="t('cameraReview.review_descriptions.title')"
        />
        <p>{{ t("cameraReview.review_descriptions.desc") }}</p>
      </template>
    </section>

    <section>
      <h3>{{ t(`${TEXT}.title`) }}</h3>
      <p>{{ t(`${TEXT}.desc`).replace(/<[^>]+>/g, "") }}</p>
      <DocsLink path="/configuration/review" />
      <p v-if="zones.length === 0">{{ t(`${TEXT}.noDefinedZones`) }}</p>
      <div class="review-status__zones">
        <fieldset
          v-for="kind in ['alerts', 'detections'] as const"
          :key="kind"
          :class="`is-${kind}`"
          :disabled="form.disabled"
        >
          <legend>{{ t(`cameraReview.review.${kind}`) }}</legend>
          <template v-if="zones.length > 0">
            <label v-if="kind === 'detections'">
              <input
                type="checkbox"
                :checked="limitDetections"
                @change="setLimit(($event.target as HTMLInputElement).checked)"
              />
              {{ t(`${TEXT}.limitDetections`) }}
            </label>
            <template v-if="kind === 'alerts' || limitDetections">
              <p>
                {{
                  t(
                    kind === "alerts"
                      ? `${TEXT}.selectAlertsZones`
                      : `${TEXT}.selectDetectionsZones`,
                  )
                }}
              </p>
              <label v-for="zone in zones" :key="zone.id">
                <input
                  type="checkbox"
                  :checked="picked(kind).includes(zone.id)"
                  @change="
                    toggle(
                      kind,
                      zone.id,
                      ($event.target as HTMLInputElement).checked,
                    )
                  "
                />
                {{ zone.label }}
              </label>
            </template>
          </template>
          <p>{{ summary(kind) }}</p>
        </fieldset>
      </div>
    </section>
  </div>
</template>

<style scoped>
.review-status {
  display: grid;
  gap: 28px;

  section {
    display: grid;
    gap: 8px;
  }

  h3 {
    font-size: var(--text-base);
    font-weight: 600;
  }

  p {
    max-inline-size: 70ch;
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }

  .toggle {
    max-inline-size: 28rem;
    margin-inline: -10px;
  }
}

.review-status__zones {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 16px;

  fieldset {
    display: grid;
    align-content: start;
    gap: 8px;
    margin: 0;
    padding: 12px 14px;
    border: 1px solid var(--glass-border);
    border-block-start: 2px solid var(--severity-alert-dim);
    border-radius: var(--radius-sm);
    background: var(--bg-elevated);

    &.is-detections {
      border-block-start-color: var(--severity-detection-dim);
    }
  }

  legend {
    float: inline-start;
    font-weight: 600;
  }

  label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 28px;
    font-size: var(--text-md);
  }

  input {
    accent-color: var(--accent-strong);
  }
}
</style>
