<script setup lang="ts">
/** Extra low-bitrate streams that go2rtc makes from one of the others. */
import { computed } from "vue";
import { cloneDeep, get } from "lodash-es";
import { Plus, Trash2 } from "@lucide/vue";
import { useT } from "@/composables/useT";
import type { LiveTranscodeConfig } from "@/settings/configTypes";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import {
  defaultTranscodeBitrate,
  reconcileTranscodeStreams,
  TRANSCODE_HEIGHTS,
} from "@/settings/liveTranscode";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import { useField } from "../context";
import FieldCard from "../FieldCard.vue";
import ChoiceInput from "../widgets/ChoiceInput.vue";

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const { t } = useT(["views/settings"]);
const { form, modified } = useField(props);

const transcode = computed<LiveTranscodeConfig>(
  () =>
    (props.modelValue as LiveTranscodeConfig | undefined) ?? {
      enabled: false,
      source: null,
      qualities: [],
    },
);
const streams = computed(
  () => (form.value.data.streams ?? {}) as Record<string, string>,
);
const restreams = computed(() =>
  Object.keys(form.value.config.go2rtc?.streams ?? {}),
);
const sources = computed(() =>
  [...new Set(Object.values(streams.value))].filter((name) =>
    restreams.value.includes(name),
  ),
);
const locked = computed(
  () => form.value.disabled || sources.value.length === 0,
);
const heights = computed(() =>
  transcode.value.qualities.map((quality) => quality.height),
);

/** The list of streams follows, in the same edit. */
function update(patch: Partial<LiveTranscodeConfig>) {
  const next = { ...transcode.value, ...patch };
  form.value.update({
    ...cloneDeep(form.value.data),
    transcode: next,
    streams: reconcileTranscodeStreams(
      form.value.cameraName ?? "",
      streams.value,
      next,
      restreams.value,
    ),
  });
}

function toggle(enabled: boolean) {
  const saved = get(form.value.baseline, [...props.path, "source"]) as
    string | null | undefined;
  // the source shown is saved with it, so a new order cannot change it
  update({
    enabled,
    source: enabled ? (transcode.value.source ?? sources.value[0]) : saved,
  });
}

const setQuality = (index: number, height: number, bitrate: number) =>
  update({
    qualities: transcode.value.qualities.with(index, { height, bitrate }),
  });
function setBitrate(index: number, event: Event) {
  const { value } = event.target as HTMLInputElement;
  // an empty field would save 0, which the server rejects
  if (value) setQuality(index, heights.value[index], Number(value));
}
const setHeight = (index: number, value: string) =>
  setQuality(index, Number(value), defaultTranscodeBitrate(Number(value)));
function add() {
  const height = TRANSCODE_HEIGHTS.find(
    (item) => !heights.value.includes(item),
  );
  if (height === undefined) return;
  update({
    qualities: [
      ...transcode.value.qualities,
      { height, bitrate: defaultTranscodeBitrate(height) },
    ],
  });
}
// heights other rows use are left out, one set in the file is kept
const heightChoices = (current: number) =>
  [...new Set([...TRANSCODE_HEIGHTS, current])]
    .filter((item) => item === current || !heights.value.includes(item))
    .sort((a, b) => b - a)
    .map((height) => ({
      value: String(height),
      label: t("configForm.liveTranscode.heightOption", { height }),
    }));
</script>

<template>
  <FieldCard
    :title="t('configForm.liveTranscode.title')"
    :description="
      t(
        sources.length > 0
          ? 'configForm.liveTranscode.description'
          : 'configForm.liveTranscode.unavailable',
      )
    "
    :modified="modified"
  >
    <ToggleSwitch
      class="live-transcode__switch"
      :label="t('configForm.liveTranscode.enable')"
      :model-value="transcode.enabled"
      :disabled="locked"
      @update:model-value="toggle"
    />
    <template v-if="transcode.enabled && sources.length > 0">
      <label class="live-transcode__field">
        <span>{{ t("configForm.liveTranscode.source") }}</span>
        <ChoiceInput
          :label="t('configForm.liveTranscode.source')"
          :model-value="transcode.source ?? sources[0]"
          :choices="sources.map((value) => ({ value, label: value }))"
          :disabled="locked"
          @update:model-value="update({ source: $event })"
        />
      </label>
      <div
        v-for="(quality, index) in transcode.qualities"
        :key="quality.height"
        class="live-transcode__quality"
      >
        <label class="live-transcode__field">
          <span>{{ t("configForm.liveTranscode.height") }}</span>
          <ChoiceInput
            :label="t('configForm.liveTranscode.height')"
            :model-value="String(quality.height)"
            :choices="heightChoices(quality.height)"
            :disabled="locked"
            @update:model-value="setHeight(index, $event)"
          />
        </label>
        <label class="live-transcode__field">
          <span>{{ t("configForm.liveTranscode.bitrate") }}</span>
          <input
            class="control"
            type="number"
            min="64"
            :value="quality.bitrate"
            :disabled="locked"
            @input="setBitrate(index, $event)"
          />
        </label>
        <IconButton
          :label="t('configForm.liveTranscode.removeQuality')"
          :disabled="locked"
          @click="
            update({ qualities: transcode.qualities.toSpliced(index, 1) })
          "
        >
          <Trash2 />
        </IconButton>
      </div>
      <AppButton
        class="live-transcode__add"
        :disabled="locked || heights.length >= TRANSCODE_HEIGHTS.length"
        @click="add"
      >
        <template #icon><Plus /></template>
        {{ t("configForm.liveTranscode.addQuality") }}
      </AppButton>
    </template>
  </FieldCard>
</template>

<style scoped>
.live-transcode__switch {
  max-inline-size: 24rem;
  margin-inline: -10px;
}

.live-transcode__field {
  display: grid;
  gap: 6px;
  max-inline-size: 24rem;

  span {
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }
}

.live-transcode__quality {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 34px;
  gap: 12px;
  align-items: end;
  max-inline-size: 28rem;
}

.live-transcode__add {
  justify-self: start;
}
</style>
