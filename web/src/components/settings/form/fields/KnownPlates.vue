<script setup lang="ts">
/** Names for license plates, each with the plates or patterns that match. */
import { computed } from "vue";
import { Plus, Trash2 } from "@lucide/vue";
import { useQuery } from "@/api/query";
import { useT } from "@/composables/useT";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ComboInput from "../../ComboInput.vue";
import KeyInput from "../../KeyInput.vue";
import { useField } from "../context";
import FieldCard from "../FieldCard.vue";

type Plates = Record<string, string[]>;

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: Plates] }>();
const { t } = useT(["views/settings", "common"]);
const { form, label, description, modified, needsRestart } = useField(props);

const plates = computed(() => (props.modelValue ?? {}) as Plates);
const entries = computed(() => Object.entries(plates.value));
const { data: seen } = useQuery<string[]>(
  ["recognized_license_plates", { split_joined: 1 }],
  { revalidateOnFocus: false },
);
const optionsFor = (name: string) =>
  (seen.value ?? []).map((value) => {
    const owner = entries.value.find(
      ([other, list]) => other !== name && list.includes(value),
    )?.[0];
    return {
      value,
      hint: owner && t("configForm.knownPlates.assignedTo", { name: owner }),
    };
  });

const setList = (name: string, list: string[]) =>
  emit("update:modelValue", { ...plates.value, [name]: list });
const rename = (from: string, to: string) =>
  emit(
    "update:modelValue",
    Object.fromEntries(
      entries.value.map(([name, list]) => [name === from ? to : name, list]),
    ),
  );
function remove(name: string) {
  const { [name]: _, ...rest } = plates.value;
  emit("update:modelValue", rest);
}
</script>

<template>
  <FieldCard
    :title="label"
    :description="description"
    :modified="modified"
    :needs-restart="needsRestart"
    collapsible
    :default-open="entries.length > 0"
  >
    <!-- keyed by place, so a name keeps the focus while it is typed -->
    <div
      v-for="([name, list], index) in entries"
      :key="index"
      class="known-plates__entry"
    >
      <div class="known-plates__row">
        <KeyInput
          :label="t('configForm.knownPlates.namePlaceholder')"
          :value="name"
          :placeholder="t('configForm.knownPlates.namePlaceholder')"
          :disabled="form.disabled"
          :is-taken="(other) => other in plates"
          @rename="rename(name, $event)"
        />
        <IconButton
          :label="`${t('common:button.delete')} ${name}`"
          :disabled="form.disabled"
          @click="remove(name)"
        >
          <Trash2 />
        </IconButton>
      </div>
      <div class="known-plates__list">
        <div v-for="(plate, at) in list" :key="at" class="known-plates__row">
          <ComboInput
            :label="t('configForm.knownPlates.platePlaceholder')"
            :model-value="plate"
            :options="optionsFor(name)"
            :placeholder="t('configForm.knownPlates.platePlaceholder')"
            :empty-text="t('configForm.knownPlates.noneDetected')"
            :disabled="form.disabled"
            @update:model-value="setList(name, list.with(at, $event))"
          />
          <IconButton
            v-if="list.length > 1"
            :label="`${t('common:button.delete')} ${plate}`"
            :disabled="form.disabled"
            @click="setList(name, list.toSpliced(at, 1))"
          >
            <Trash2 />
          </IconButton>
        </div>
        <AppButton
          size="sm"
          :disabled="form.disabled"
          @click="setList(name, [...list, ''])"
        >
          <template #icon><Plus /></template>
          {{ t("common:button.add") }}
        </AppButton>
      </div>
    </div>
    <AppButton
      class="known-plates__add"
      :disabled="form.disabled || '' in plates"
      @click="setList('', [''])"
    >
      <template #icon><Plus /></template>
      {{ t("common:button.add") }}
    </AppButton>
  </FieldCard>
</template>

<style scoped>
.known-plates__entry,
.known-plates__list {
  display: grid;
  gap: 10px;
}

.known-plates__list {
  justify-items: start;
  margin-inline-start: 6px;
  padding-inline-start: 14px;
  border-inline-start: 2px solid var(--glass-border);
}

.known-plates__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 34px;
  gap: 8px;
  align-items: center;
  inline-size: 100%;
  max-inline-size: 28rem;
}

.known-plates__add {
  justify-self: start;
}
</style>
