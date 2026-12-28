<script setup lang="ts">
/** Entries of an object whose keys the user chooses. */
import { computed, shallowRef } from "vue";
import { Plus, Trash2 } from "@lucide/vue";
import { useT } from "@/composables/useT";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import { applySchemaDefaults } from "@/settings/schema";
import { schemaTypes, uiOptions } from "@/settings/uiSchema";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { useFormContext } from "./context";
import SchemaField from "./SchemaField.vue";

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: Record<string, unknown>;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings", "common"]);
const form = useFormContext();

const entrySchema = computed(
  () => props.schema.additionalProperties as FormSchema,
);
const entryUi = computed(
  () => (props.ui.additionalProperties as UiSchema | undefined) ?? {},
);
const options = computed(() => ({
  ...uiOptions(props.ui),
  ...uiOptions(entryUi.value),
}));
const isObject = computed(() =>
  schemaTypes(entrySchema.value).includes("object"),
);
/** the keys come from elsewhere, eg one filter for each tracked label */
const fixedKeys = computed(
  () => options.value.additionalPropertyKeyReadonly === true,
);
const canAdd = computed(
  () => !fixedKeys.value && uiOptions(props.ui).expandable !== false,
);
const keys = computed(() =>
  Object.keys(props.modelValue).filter(
    (key) => !(key in (props.schema.properties ?? {})),
  ),
);

const optionText = (name: string, fallback: string) =>
  t((options.value[name] as string | undefined) ?? fallback);
const keyLabel = computed(() =>
  optionText(
    "additionalPropertyKeyLabel",
    "configForm.additionalProperties.keyLabel",
  ),
);
const keyPlaceholder = computed(() =>
  optionText(
    "additionalPropertyKeyPlaceholder",
    "configForm.additionalProperties.keyPlaceholder",
  ),
);

/** A key that was saved may be in use elsewhere and cannot be renamed. */
const isLocked = (key: string) =>
  options.value.preventKeyRename === true && key in form.value.baseline;

const keyError = shallowRef<{ key: string; message: string }>();
function checkKey(key: string, current?: string): boolean {
  const pattern = options.value.additionalPropertyKeyPattern as
    string | undefined;
  const valid =
    key !== "" &&
    (!pattern || new RegExp(pattern).test(key)) &&
    (key === current || !(key in props.modelValue));
  keyError.value = valid
    ? undefined
    : {
        key: current ?? "",
        message: t(
          pattern && key !== "" && !new RegExp(pattern).test(key)
            ? "configForm.additionalProperties.keyPatternError"
            : "views/app:settings.keyInvalid",
        ),
      };
  return valid;
}

const newKey = shallowRef("");
function add() {
  const key = newKey.value.trim();
  if (!checkKey(key)) return;
  newKey.value = "";
  const schema = entrySchema.value;
  const types = schemaTypes(schema);
  const empty = types.includes("object")
    ? applySchemaDefaults(schema, {})
    : types.includes("array")
      ? []
      : types.includes("boolean")
        ? false
        : types.includes("string")
          ? ""
          : (schema.minimum ?? 0);
  emit("update:modelValue", {
    ...props.modelValue,
    [key]: schema.default ?? empty,
  });
}

function rename(from: string, event: Event) {
  const input = event.target as HTMLInputElement;
  const to = input.value.trim();
  if (to === from || !checkKey(to, from)) return;
  // rebuilt entry by entry so the renamed one keeps its place
  emit(
    "update:modelValue",
    Object.fromEntries(
      Object.entries(props.modelValue).map(([key, value]) => [
        key === from ? to : key,
        value,
      ]),
    ),
  );
}

function remove(key: string) {
  const { [key]: _, ...rest } = props.modelValue;
  emit("update:modelValue", rest);
}
</script>

<template>
  <div class="dict-fields">
    <template v-for="key in keys" :key="key">
      <SchemaField
        v-if="fixedKeys"
        :path="[...path, key]"
        :schema="entrySchema"
        :ui="entryUi"
        :model-value="modelValue[key]"
        @update:model-value="
          emit('update:modelValue', { ...modelValue, [key]: $event })
        "
      />
      <div v-else class="dict-fields__entry" :class="{ 'is-object': isObject }">
        <label class="dict-fields__key">
          <span>{{ keyLabel }}</span>
          <strong v-if="isLocked(key)">{{ key }}</strong>
          <input
            v-else
            class="control"
            type="text"
            :value="key"
            :placeholder="keyPlaceholder"
            :disabled="form.disabled"
            :aria-invalid="keyError?.key === key"
            @change="rename(key, $event)"
          />
        </label>
        <div class="dict-fields__value">
          <span v-if="!isObject">{{
            t("configForm.additionalProperties.valueLabel")
          }}</span>
          <SchemaField
            :path="[...path, key]"
            :schema="entrySchema"
            :ui="entryUi"
            :model-value="modelValue[key]"
            bare
            @update:model-value="
              emit('update:modelValue', { ...modelValue, [key]: $event })
            "
          />
        </div>
        <IconButton
          class="dict-fields__remove"
          :label="`${t('configForm.additionalProperties.remove')} ${key}`"
          size="sm"
          :disabled="form.disabled"
          @click="remove(key)"
        >
          <Trash2 />
        </IconButton>
      </div>
    </template>
    <form v-if="canAdd" class="dict-fields__add" @submit.prevent="add">
      <input
        v-model="newKey"
        class="control"
        type="text"
        :placeholder="keyPlaceholder"
        :aria-label="keyLabel"
        :aria-invalid="keyError?.key === ''"
        :disabled="form.disabled"
      />
      <AppButton type="submit" :disabled="form.disabled || !newKey.trim()">
        <template #icon><Plus /></template>
        {{ t("common:button.add") }}
      </AppButton>
    </form>
    <p v-if="keyError" class="dict-fields__error" role="alert">
      {{ keyError.message }}
    </p>
  </div>
</template>

<style scoped>
.dict-fields {
  display: grid;
  gap: 16px;
}

.dict-fields__entry {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) auto;
  gap: 8px 12px;
  align-items: end;

  &.is-object {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 18px 12px;
    padding: 14px 16px 18px;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius);
    background: var(--bg-elevated);

    .dict-fields__value {
      grid-row: 2;
      grid-column: 1 / -1;
    }
  }
}

.dict-fields__key,
.dict-fields__value {
  display: grid;
  gap: 6px;
  min-inline-size: 0;
  max-inline-size: 100%;

  > span {
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }

  strong {
    min-block-size: 36px;
    align-content: center;
    overflow-wrap: anywhere;
  }
}

.is-object .dict-fields__key {
  max-inline-size: 24rem;
}

.dict-fields__add {
  display: flex;
  gap: 8px;

  .control {
    max-inline-size: 20rem;
  }
}

.dict-fields__error {
  font-size: var(--text-sm);
  color: var(--danger);
}
</style>
