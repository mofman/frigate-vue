<script setup lang="ts">
/** The streams Frigate reads from a camera and what each one is used for. */
import { computed, shallowRef } from "vue";
import { Plus, Trash2 } from "@lucide/vue";
import { useT } from "@/composables/useT";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import { applySchemaDefaults } from "@/settings/schema";
import {
  buildRestreamPath,
  parseRestreamStreamName,
  RESTREAM_PRESET,
  type StreamSourceMode,
} from "@/settings/streamSource";
import { maskCredentials } from "@/utils/credentialMask";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ComboInput from "../../ComboInput.vue";
import { useField } from "../context";
import FieldCard from "../FieldCard.vue";
import SchemaField from "../SchemaField.vue";

type Input = {
  path?: string;
  roles?: string[];
  hwaccel_args?: unknown;
  input_args?: unknown;
};

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: Input[]] }>();
const { t } = useT(["views/settings", "common"]);
const { form } = useField(props);

const inputs = computed(() => (props.modelValue ?? []) as Input[]);
const itemSchema = computed(() => props.schema.items as FormSchema);
const itemUi = computed(() => (props.ui.items as UiSchema | undefined) ?? {});
const pathUi = { "ui:widget": "cameraPath", "ui:options": { size: "full" } };
const restreams = computed(() =>
  Object.keys(form.value.config.go2rtc?.streams ?? {}).sort(),
);

// a card's own state follows it when an earlier one is removed
let nextId = 0;
const cards = shallowRef<{ id: number; mode?: StreamSourceMode }[]>([]);
const cardAt = (index: number) => {
  while (cards.value.length <= index) cards.value.push({ id: nextId++ });
  return cards.value[index];
};

const modeOf = (input: Input, index: number): StreamSourceMode => {
  const chosen = cardAt(index).mode;
  if (chosen) return chosen;
  const stream = parseRestreamStreamName(input.path);
  return stream && restreams.value.includes(stream) ? "restream" : "manual";
};
const hasRole = (input: Input, role: string) =>
  input.roles?.includes(role) ?? false;

/** Only the stream that is decoded has a use for hardware acceleration. */
const save = (next: Input[]) =>
  emit(
    "update:modelValue",
    next.map((input) => {
      const args = input.hwaccel_args;
      const isSet = Array.isArray(args) ? args.length > 0 : !!args;
      return isSet && !hasRole(input, "detect")
        ? { ...input, hwaccel_args: undefined }
        : input;
    }),
  );
const patch = (index: number, changes: Input) =>
  save(inputs.value.with(index, { ...inputs.value[index], ...changes }));

function setMode(index: number, mode: StreamSourceMode) {
  cards.value = cards.value.with(index, { ...cardAt(index), mode });
  // only undo the preset that picking a stream has set; the url stays
  if (mode === "manual" && inputs.value[index].input_args === RESTREAM_PRESET) {
    patch(index, { input_args: undefined });
  }
}

const pickStream = (index: number, name: string) =>
  patch(index, {
    path: buildRestreamPath(name),
    input_args: RESTREAM_PRESET,
  });

function remove(index: number) {
  cards.value = cards.value.toSpliced(index, 1);
  save(inputs.value.toSpliced(index, 1));
}
const add = () =>
  save([...inputs.value, applySchemaDefaults(itemSchema.value, {}) as Input]);

const fieldsOf = (input: Input) =>
  ["roles", "input_args", "hwaccel_args"].filter(
    (name) => name !== "hwaccel_args" || hasRole(input, "detect"),
  );
const modes = computed(() =>
  (["restream", "manual"] as const).map((value) => ({
    value,
    label: t(`configForm.cameraInputs.sourceMode.${value}`),
  })),
);
</script>

<template>
  <FieldCard
    v-for="(input, index) in inputs"
    :key="cardAt(index).id"
    :title="t('configForm.cameraInputs.itemTitle', { index: index + 1 })"
    :description="maskCredentials(input.path ?? '')"
    collapsible
    default-open
  >
    <template #actions>
      <IconButton
        size="sm"
        :label="t('common:button.delete')"
        :disabled="form.disabled"
        @click="remove(index)"
      >
        <Trash2 />
      </IconButton>
    </template>
    <div class="camera-inputs__modes" role="radiogroup">
      <label v-for="mode in modes" :key="mode.value">
        <input
          type="radio"
          :name="`input-${cardAt(index).id}-mode`"
          :value="mode.value"
          :checked="modeOf(input, index) === mode.value"
          :disabled="
            form.disabled || (mode.value === 'restream' && !restreams.length)
          "
          @change="setMode(index, mode.value)"
        />
        {{ mode.label }}
      </label>
      <p v-if="restreams.length === 0">
        {{ t("configForm.cameraInputs.sourceMode.noGo2rtcStreams") }}
      </p>
    </div>
    <label
      v-if="modeOf(input, index) === 'restream'"
      class="camera-inputs__stream"
    >
      <span>{{
        t("configForm.cameraInputs.sourceMode.go2rtcStreamLabel")
      }}</span>
      <ComboInput
        strict
        :label="t('configForm.cameraInputs.sourceMode.go2rtcStreamLabel')"
        :model-value="parseRestreamStreamName(input.path) ?? ''"
        :options="restreams.map((value) => ({ value }))"
        :placeholder="
          t('configForm.cameraInputs.sourceMode.go2rtcStreamPlaceholder')
        "
        :empty-text="t('configForm.cameraInputs.sourceMode.noMatchingStreams')"
        :disabled="form.disabled"
        @update:model-value="pickStream(index, $event)"
      />
    </label>
    <SchemaField
      v-else
      :path="[...path, index, 'path']"
      :schema="itemSchema.properties?.path ?? {}"
      :ui="pathUi"
      :model-value="input.path"
      @update:model-value="patch(index, { path: $event as string })"
    />
    <SchemaField
      v-for="name in fieldsOf(input)"
      :key="name"
      :path="[...path, index, name]"
      :schema="itemSchema.properties?.[name] ?? {}"
      :ui="itemUi[name] ?? {}"
      :model-value="input[name as keyof Input]"
      @update:model-value="patch(index, { [name]: $event })"
    />
  </FieldCard>
  <AppButton class="camera-inputs__add" :disabled="form.disabled" @click="add">
    <template #icon><Plus /></template>
    {{ t("common:button.add") }}
  </AppButton>
</template>

<style scoped>
.camera-inputs__modes {
  display: grid;
  gap: 2px;

  label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 28px;
    font-size: var(--text-md);
    cursor: pointer;

    &:has(:disabled) {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  input {
    accent-color: var(--accent-strong);
  }

  p {
    font-size: var(--text-sm);
    color: var(--text-tertiary);
  }
}

.camera-inputs__stream {
  display: grid;
  gap: 6px;
  max-inline-size: 24rem;

  span {
    font-size: var(--text-base);
    font-weight: 500;
  }
}

.camera-inputs__add {
  justify-self: start;
}
</style>
