<script setup lang="ts">
/** One of the schema's allowed values. */
import { computed } from "vue";
import { i18next } from "@/i18n";
import { useT } from "@/composables/useT";
import { schemaTypes } from "@/settings/uiSchema";
import type { FormSchema } from "@/settings/formTypes";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);

const enumOf = (schema: FormSchema): unknown[] =>
  schema.enum ?? [...(schema.anyOf ?? [])].flatMap(enumOf);

const isNullable = computed(() => schemaTypes(props.schema).includes("null"));
const options = computed(() => {
  const prefix = props.options.enumI18nPrefix as string | undefined;
  return enumOf(props.schema)
    .filter((value) => value !== null)
    .map((value) => {
      const key = `${prefix}.${String(value)}`;
      // names chosen by the user, eg model scenes, have no translation
      const known = !!prefix && i18next.exists(key, { ns: "views/settings" });
      return { value, label: known ? t(key) : String(value) };
    });
});

function onChange(event: Event) {
  const { value } = event.target as HTMLSelectElement;
  const option = options.value.find((item) => String(item.value) === value);
  emit("update:modelValue", option ? option.value : null);
}
</script>

<template>
  <select
    :id="id"
    class="control"
    :value="String(modelValue ?? '')"
    :disabled="disabled"
    :aria-label="label"
    @change="onChange"
  >
    <option
      v-if="isNullable || modelValue === undefined || modelValue === null"
      value=""
      :disabled="!isNullable"
    >
      {{ isNullable ? t("configForm.ffmpegArgs.none") : "" }}
    </option>
    <option
      v-for="option in options"
      :key="String(option.value)"
      :value="String(option.value)"
    >
      {{ option.label }}
    </option>
  </select>
</template>
