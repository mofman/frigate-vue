<script setup lang="ts">
/** One value: name and description on one side, its widget on the other. */
import { computed } from "vue";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import { uiOptions } from "@/settings/uiSchema";
import DocsLink from "../DocsLink.vue";
import { useField } from "./context";
import FieldMarks from "./FieldMarks.vue";
import { widgetFor } from "./widgets";

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
  required?: boolean;
  /** only the widget, for dict entries whose key is the name */
  bare?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const {
  form,
  label,
  description,
  docs,
  textKey,
  modified,
  needsRestart,
  runtimeOverride,
  nestedErrors,
} = useField(props);
const options = computed(() => uiOptions(props.ui));
const widget = computed(() =>
  widgetFor(props.schema, options.value.widget as string | undefined),
);
const id = computed(() => `field-${props.path.join("-")}`);
</script>

<template>
  <div
    class="field-row"
    :class="[`is-${options.size ?? 'sm'}`, { 'is-bare': bare }]"
    :data-field-id="textKey"
  >
    <div v-if="!bare" class="field-row__text">
      <div class="field-row__heading">
        <label
          :for="id"
          :class="{
            'is-modified': modified,
            'is-invalid': nestedErrors.length > 0,
          }"
          >{{ label }}<span v-if="required" aria-hidden="true"> *</span></label
        >
        <FieldMarks
          :needs-restart="needsRestart"
          :runtime="
            runtimeOverride ? { value: runtimeOverride.runtime } : undefined
          "
        />
      </div>
      <p v-if="description && options.suppressDescription !== true">
        {{ description }}
      </p>
      <DocsLink v-if="docs" :path="docs" />
    </div>
    <div class="field-row__control">
      <component
        :is="widget"
        :id="id"
        :label="label"
        :schema="schema"
        :options="options"
        :model-value="modelValue"
        :disabled="form.disabled"
        :path="path"
        @update:model-value="emit('update:modelValue', $event)"
      />
      <p v-if="nestedErrors.length > 0" class="field-row__error" role="alert">
        {{ nestedErrors[0] }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.field-row {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  gap: 8px 32px;
  align-items: start;

  &.is-bare {
    grid-template-columns: minmax(0, 1fr);
  }

  @container form (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.field-row__text {
  display: grid;
  gap: 4px;

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }
}

.field-row__heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  min-block-size: 24px;

  label {
    font-size: var(--text-base);
    font-weight: 500;

    &.is-modified {
      color: var(--warning);
    }

    &.is-invalid {
      color: var(--danger);
    }
  }
}

.field-row__control {
  display: grid;
  gap: 6px;
  min-inline-size: 0;
  max-inline-size: 24rem;

  .is-xs > & {
    max-inline-size: 20rem;
  }

  .is-md > & {
    max-inline-size: 28rem;
  }

  .is-lg > & {
    max-inline-size: 42rem;
  }

  .is-full > & {
    max-inline-size: none;
  }
}

.field-row__error {
  font-size: var(--text-sm);
  color: var(--danger);
}
</style>
