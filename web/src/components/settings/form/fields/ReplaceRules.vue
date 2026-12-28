<script setup lang="ts">
/** Regex and replacement pairs applied to recognized plates. */
import { computed } from "vue";
import { Plus, Trash2 } from "@lucide/vue";
import { useT } from "@/composables/useT";
import { fieldLabel, type FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { useField } from "../context";
import FieldCard from "../FieldCard.vue";

type Rule = { pattern?: string; replacement?: string };
const COLUMNS = ["pattern", "replacement"] as const;

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: Rule[]] }>();
const { t } = useT(["common"]);
const { form, label, description, modified, needsRestart } = useField(props);

const rules = computed(() => (props.modelValue ?? []) as Rule[]);
const columns = computed(() => {
  const { properties } = props.schema.items as FormSchema;
  return COLUMNS.map((key) => ({
    key,
    label: fieldLabel(
      [...props.path, key],
      properties?.[key] ?? {},
      form.value,
    ),
  }));
});

const edit = (index: number, key: keyof Rule, event: Event) =>
  emit(
    "update:modelValue",
    rules.value.with(index, {
      ...rules.value[index],
      [key]: (event.target as HTMLInputElement).value,
    }),
  );
</script>

<template>
  <FieldCard
    :title="label"
    :description="description"
    :modified="modified"
    :needs-restart="needsRestart"
    collapsible
    :default-open="rules.length > 0"
  >
    <div v-for="(rule, index) in rules" :key="index" class="replace-rules__row">
      <label v-for="column in columns" :key="column.key">
        <span>{{ column.label }}</span>
        <input
          class="control mono"
          type="text"
          :value="rule[column.key] ?? ''"
          :disabled="form.disabled"
          @input="edit(index, column.key, $event)"
        />
      </label>
      <IconButton
        :label="t('button.delete')"
        :disabled="form.disabled"
        @click="emit('update:modelValue', rules.toSpliced(index, 1))"
      >
        <Trash2 />
      </IconButton>
    </div>
    <AppButton
      class="replace-rules__add"
      :disabled="form.disabled"
      @click="
        emit('update:modelValue', [...rules, { pattern: '', replacement: '' }])
      "
    >
      <template #icon><Plus /></template>
      {{ t("button.add") }}
    </AppButton>
  </FieldCard>
</template>

<style scoped>
.replace-rules__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: 10px;
  align-items: end;

  label {
    display: grid;
    gap: 6px;
  }

  span {
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }
}

.replace-rules__add {
  justify-self: start;
}
</style>
