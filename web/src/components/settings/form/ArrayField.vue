<script setup lang="ts">
/** A list of objects, one card each. */
import { computed } from "vue";
import { Plus, Trash2 } from "@lucide/vue";
import { useT } from "@/composables/useT";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import { applySchemaDefaults } from "@/settings/schema";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { useField } from "./context";
import FieldCard from "./FieldCard.vue";
import SchemaField from "./SchemaField.vue";

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["common", "views/settings"]);
const { form, label, description, modified, needsRestart } = useField(props);

const items = computed(() =>
  Array.isArray(props.modelValue) ? (props.modelValue as unknown[]) : [],
);
const itemSchema = computed(() => props.schema.items as FormSchema);

const replace = (index: number, value: unknown) =>
  emit("update:modelValue", items.value.with(index, value));
const remove = (index: number) =>
  emit("update:modelValue", items.value.toSpliced(index, 1));
const add = () =>
  emit("update:modelValue", [
    ...items.value,
    applySchemaDefaults(itemSchema.value, {}),
  ]);
</script>

<template>
  <FieldCard
    :title="label"
    :description="description"
    :modified="modified"
    :needs-restart="needsRestart"
  >
    <div v-for="(item, index) in items" :key="index" class="array-field__item">
      <SchemaField
        :path="[...path, index]"
        :schema="itemSchema"
        :ui="(ui.items as UiSchema | undefined) ?? {}"
        :model-value="item"
        bare
        @update:model-value="replace(index, $event)"
      />
      <IconButton
        :label="t('views/settings:configForm.additionalProperties.remove')"
        size="sm"
        :disabled="form.disabled"
        @click="remove(index)"
      >
        <Trash2 />
      </IconButton>
    </div>
    <AppButton class="array-field__add" :disabled="form.disabled" @click="add">
      <template #icon><Plus /></template>
      {{ t("button.add") }}
    </AppButton>
  </FieldCard>
</template>

<style scoped>
.array-field__item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: start;
  padding-block-end: 18px;
  border-block-end: 1px solid var(--glass-border);
}

.array-field__add {
  justify-self: start;
}
</style>
