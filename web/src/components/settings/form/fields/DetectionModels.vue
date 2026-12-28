<script setup lang="ts">
/** The detection models, each with its scene, hardware and source. */
import { computed, shallowRef } from "vue";
import { Plus, Trash2 } from "@lucide/vue";
import { i18next } from "@/i18n";
import { useQuery } from "@/api/query";
import { useT } from "@/composables/useT";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import { DEFAULT_SCENE, getSceneLabel } from "@/settings/modelUtil";
import { applySchemaDefaults } from "@/settings/schema";
import { pathKey } from "@/settings/validate";
import type { DetectionHardware } from "@/types/hardware";
import { summarizeDevices } from "@/utils/detectionHardware";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { useField } from "../context";
import FieldCard from "../FieldCard.vue";
import SchemaField from "../SchemaField.vue";
import HardwarePicker from "./HardwarePicker.vue";
import ModelSource from "./ModelSource.vue";

type Model = {
  scene?: string;
  devices?: string[];
  path?: string | null;
  [key: string]: unknown;
};

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: Model[]] }>();
const { t } = useT(["views/settings", "common"]);
const { form } = useField(props);

const FIELDS = [
  "path",
  "labelmap_path",
  "width",
  "height",
  "input_pixel_format",
  "input_tensor",
  "input_dtype",
  "model_type",
];
// Frigate+ supplies everything about its models but the path
const fieldsOf = (model: Model) =>
  model.path?.startsWith("plus://") ? ["path"] : FIELDS;

const models = computed(() => (props.modelValue ?? []) as Model[]);
const itemSchema = computed(() => props.schema.items as FormSchema);
const itemUi = computed(() => (props.ui.items as UiSchema | undefined) ?? {});
const { data: hardware, error } = useQuery<DetectionHardware[]>(
  "hardware/probe",
  { revalidateOnFocus: false },
);

// a scene can be renamed and a model removed, so cards have an id of their own
let nextId = 0;
const ids = shallowRef<number[]>([]);
const idAt = (index: number) => {
  while (ids.value.length <= index) ids.value.push(nextId++);
  return ids.value[index];
};

/** Cameras whose scene has no model of its own run the default one. */
function cameraCount(scene: string | undefined): number {
  const known = models.value.map((model) => model.scene ?? DEFAULT_SCENE);
  return Object.values(form.value.config.cameras).filter((camera) => {
    const wanted = camera.detect?.scene ?? DEFAULT_SCENE;
    return (
      (known.includes(wanted) ? wanted : DEFAULT_SCENE) ===
      (scene ?? DEFAULT_SCENE)
    );
  }).length;
}

const sceneName = (scene: string | undefined) =>
  getSceneLabel(i18next.t, scene);
const summary = (model: Model) =>
  [
    summarizeDevices(hardware.value ?? [], model.devices ?? []) ??
      t("detectionModels.hardware.none"),
    t("detectionModels.cameras", { count: cameraCount(model.scene) }),
  ].join(" • ");

const claimedBeside = (index: number): Record<string, string> =>
  Object.fromEntries(
    models.value.flatMap((model, other) =>
      other === index
        ? []
        : (model.devices ?? []).map((device) => [
            device,
            model.scene ? sceneName(model.scene) : String(other + 1),
          ]),
    ),
  );
// the form leaves out Frigate+ details; the path finds them, since the
// position and the scene of a model can both change
const plusIdOf = (model: Model) =>
  form.value.config.models?.find((saved) => saved.path === model.path)?.plus
    ?.id;

const patch = (index: number, changes: Model) =>
  emit(
    "update:modelValue",
    models.value.with(index, { ...models.value[index], ...changes }),
  );
const add = () =>
  emit("update:modelValue", [
    ...models.value,
    {
      ...(applySchemaDefaults(itemSchema.value, {}) as Model),
      scene: "",
      devices: [],
    },
  ]);
function remove(index: number) {
  ids.value = ids.value.toSpliced(index, 1);
  emit("update:modelValue", models.value.toSpliced(index, 1));
}
const errorsAt = (index: number, field: string) =>
  form.value.errors[pathKey([...props.path, index, field])] ?? [];
</script>

<template>
  <FieldCard
    v-for="(model, index) in models"
    :key="idAt(index)"
    :title="sceneName(model.scene)"
    :description="summary(model)"
    collapsible
    default-open
  >
    <template #actions>
      <IconButton
        v-if="models.length > 1"
        size="sm"
        :label="t('common:button.delete')"
        :disabled="form.disabled"
        @click="remove(index)"
      >
        <Trash2 />
      </IconButton>
    </template>
    <div class="detection-models__scene">
      <label :for="`model-${index}-scene`">{{
        t("detectionModels.scene.label")
      }}</label>
      <input
        :id="`model-${index}-scene`"
        class="control"
        type="text"
        :value="model.scene ?? ''"
        :placeholder="t('detectionModels.scene.placeholder')"
        :disabled="form.disabled"
        :aria-invalid="errorsAt(index, 'scene').length > 0"
        @input="
          patch(index, {
            scene: ($event.target as HTMLInputElement).value.trim(),
          })
        "
      />
      <p v-if="errorsAt(index, 'scene')[0]" role="alert">
        {{ errorsAt(index, "scene")[0] }}
      </p>
      <p>{{ t("detectionModels.scene.description") }}</p>
    </div>
    <HardwarePicker
      :id-prefix="`model-${index}`"
      :hardware="error ? [] : hardware"
      :devices="model.devices ?? []"
      :claimed="claimedBeside(index)"
      :camera-count="cameraCount(model.scene)"
      :disabled="form.disabled"
      @change="patch(index, { devices: $event })"
    />
    <p v-if="errorsAt(index, 'devices')[0]" role="alert">
      {{ errorsAt(index, "devices")[0] }}
    </p>
    <ModelSource
      :path="model.path"
      :plus-id="plusIdOf(model)"
      :detector="model.devices?.[0]?.split(':')[0]"
      :disabled="form.disabled"
      @change="patch(index, { path: $event })"
    >
      <SchemaField
        v-for="name in fieldsOf(model)"
        :key="name"
        :path="[...path, index, name]"
        :schema="itemSchema.properties?.[name] ?? {}"
        :ui="itemUi[name] ?? {}"
        :model-value="model[name]"
        @update:model-value="patch(index, { [name]: $event })"
      />
    </ModelSource>
  </FieldCard>
  <AppButton
    class="detection-models__add"
    :disabled="form.disabled"
    @click="add"
  >
    <template #icon><Plus /></template>
    {{ t("detectionModels.addModel") }}
  </AppButton>
</template>

<style scoped>
.detection-models__scene {
  display: grid;
  gap: 6px;
  max-inline-size: 42rem;

  label {
    font-size: var(--text-base);
    font-weight: 500;
  }

  .control {
    max-inline-size: 24rem;
  }
}

p {
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--text-tertiary);

  &[role="alert"] {
    color: var(--danger);
  }
}

.detection-models__add {
  justify-self: start;
}
</style>
