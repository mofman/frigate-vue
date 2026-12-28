<script setup lang="ts">
/** The streams offered in the live view, best first. */
import { computed, shallowRef, watch } from "vue";
import { isEqual } from "lodash-es";
import { ArrowDownWideNarrow, Plus, Trash2 } from "@lucide/vue";
import { http } from "@/api/http";
import { useT } from "@/composables/useT";
import type { LiveTranscodeConfig } from "@/settings/configTypes";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import {
  isTranscodeStreamName,
  transcodeBitrateFor,
} from "@/settings/liveTranscode";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ComboInput from "../../ComboInput.vue";
import KeyInput from "../../KeyInput.vue";
import SortableList from "../../SortableList.vue";
import { setFieldValue, useField } from "../context";
import FieldCard from "../FieldCard.vue";

type Streams = Record<string, string>;
/** kbps as measured, or as set for a transcoded stream */
type Rate = { kbps: number; isSet: boolean } | undefined;

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: Streams] }>();
const { t } = useT(["views/settings", "common"]);
const { form, label, description, modified, needsRestart } = useField(props);

const camera = computed(() => form.value.cameraName ?? "");
const streams = computed(() => (props.modelValue ?? {}) as Streams);
const names = computed(() => Object.keys(streams.value));
const restreams = computed(() =>
  Object.keys(form.value.config.go2rtc?.streams ?? {}).sort(),
);
const options = computed(() => restreams.value.map((value) => ({ value })));
const isGenerated = (stream: string) =>
  isTranscodeStreamName(camera.value, stream) &&
  !restreams.value.includes(stream);

// a row keeps its id through a rename, or the name field would lose the focus
const ids = new Map<string, number>();
let nextId = 0;
const rows = computed(() =>
  names.value.map((name) => {
    if (!ids.has(name)) ids.set(name, nextId++);
    return ids.get(name) as number;
  }),
);
const nameOf = (id: number) =>
  names.value.find((name) => ids.get(name) === id) ?? "";

const pick = (order: string[], source = streams.value): Streams =>
  Object.fromEntries(order.map((name) => [name, source[name]]));

function rename(from: string, to: string) {
  const id = ids.get(from);
  ids.delete(from);
  if (id !== undefined) ids.set(to, id);
  emit(
    "update:modelValue",
    Object.fromEntries(
      Object.entries(streams.value).map(([name, stream]) => [
        name === from ? to : name,
        stream,
      ]),
    ),
  );
}
const setStream = (name: string, stream: string) =>
  emit("update:modelValue", { ...streams.value, [name]: stream });
const remove = (name: string) =>
  emit("update:modelValue", pick(names.value.filter((item) => item !== name)));

// --- order by bitrate ------------------------------------------------------
const transcode = computed(
  () => form.value.data.transcode as LiveTranscodeConfig | undefined,
);
const measuring = shallowRef(false);
const rates = shallowRef(new Map<string, Rate>());
// rates describe the streams as they were measured; the order does not matter
watch([streams, transcode], (now, before) => {
  if (!isEqual(now, before)) rates.value = new Map();
});

async function measure(stream: string): Promise<[string, Rate]> {
  const kbps = transcodeBitrateFor(camera.value, stream, transcode.value);
  if (kbps !== undefined) return [stream, { kbps, isSet: true }];
  try {
    const result = await http.get<{ kbps: number }>(
      `go2rtc/streams/${encodeURIComponent(stream)}/bitrate`,
    );
    return [stream, { kbps: result.kbps, isSet: false }];
  } catch {
    return [stream, undefined];
  }
}

async function autoOrder() {
  measuring.value = true;
  const measured = new Map(
    await Promise.all(Object.values(streams.value).map(measure)),
  );
  measuring.value = false;
  // stable, so streams that could not be measured keep their order at the end
  const kbps = (name: string) => measured.get(streams.value[name])?.kbps ?? -1;
  const order = names.value.toSorted((a, b) => kbps(b) - kbps(a));
  if (!isEqual(order, names.value)) {
    setFieldValue(form.value, props.path, pick(order));
  }
  rates.value = measured;
}

function rateText(stream: string): string | undefined {
  if (!rates.value.has(stream)) return undefined;
  const rate = rates.value.get(stream);
  if (!rate) return t("configForm.liveStreams.rateFailed");
  return t(`configForm.liveStreams.${rate.isSet ? "rateSet" : "rate"}`, {
    kbps: rate.kbps,
  });
}
</script>

<template>
  <FieldCard
    :title="label"
    :description="description"
    :modified="modified"
    :needs-restart="needsRestart"
  >
    <SortableList
      v-if="rows.length > 0"
      :items="rows"
      :handle-label="t('configForm.liveStreams.reorderHandle')"
      :disabled="form.disabled"
      @reorder="emit('update:modelValue', pick($event.map(nameOf)))"
    >
      <template #default="{ item }">
        <div class="live-streams__row">
          <label>
            <span>{{ t("configForm.liveStreams.streamNameLabel") }}</span>
            <KeyInput
              :label="t('configForm.liveStreams.streamNameLabel')"
              :value="nameOf(item)"
              :placeholder="t('configForm.liveStreams.streamNamePlaceholder')"
              :disabled="form.disabled"
              :is-taken="(name) => name in streams"
              @rename="rename(nameOf(item), $event)"
            />
          </label>
          <div>
            <span>
              {{ t("configForm.liveStreams.go2rtcStreamLabel") }}
              <small v-if="isGenerated(streams[nameOf(item)])">{{
                t("configForm.liveStreams.transcodedBadge")
              }}</small>
            </span>
            <ComboInput
              :label="t('configForm.liveStreams.go2rtcStreamLabel')"
              :model-value="streams[nameOf(item)] ?? ''"
              :options="options"
              :placeholder="t('configForm.liveStreams.go2rtcStreamPlaceholder')"
              :empty-text="t('configForm.liveStreams.noGo2rtcStreams')"
              :disabled="form.disabled || isGenerated(streams[nameOf(item)])"
              @update:model-value="setStream(nameOf(item), $event)"
            />
          </div>
          <IconButton
            v-if="!isGenerated(streams[nameOf(item)])"
            :label="t('common:button.delete')"
            :disabled="form.disabled"
            @click="remove(nameOf(item))"
          >
            <Trash2 />
          </IconButton>
          <p v-if="rateText(streams[nameOf(item)])">
            {{ rateText(streams[nameOf(item)]) }}
          </p>
        </div>
      </template>
    </SortableList>
    <div class="live-streams__actions">
      <AppButton
        :disabled="form.disabled || '' in streams"
        @click="setStream('', '')"
      >
        <template #icon><Plus /></template>
        {{ t("configForm.liveStreams.addStream") }}
      </AppButton>
      <AppButton
        :disabled="form.disabled || measuring || rows.length < 2"
        :title="t('configForm.liveStreams.autoOrderTips')"
        @click="autoOrder"
      >
        <template #icon><ArrowDownWideNarrow /></template>
        {{
          t(
            measuring
              ? "configForm.liveStreams.measuring"
              : "configForm.liveStreams.autoOrder",
          )
        }}
      </AppButton>
    </div>
  </FieldCard>
</template>

<style scoped>
.live-streams__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 34px;
  gap: 6px 12px;
  align-items: end;

  > :is(label, div) {
    display: grid;
    gap: 6px;
  }

  span {
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }

  small {
    margin-inline-start: 6px;
    color: var(--accent-text);
  }

  p {
    grid-column: 2;
    font-size: var(--text-sm);
    color: var(--text-tertiary);
  }

  @container form (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr) 34px;

    > :is(label, div) {
      grid-column: 1;
    }

    > :is(p) {
      grid-column: 1;
    }
  }
}

.live-streams__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
