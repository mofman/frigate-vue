<script setup lang="ts">
/** Properties of an object in order, with groups and an advanced part. */
import { computed, shallowRef, watch } from "vue";
import { get, isEqual } from "lodash-es";
import { ChevronRight } from "@lucide/vue";
import { i18next } from "@/i18n";
import { useT } from "@/composables/useT";
import { humanizeKey, type FieldPath } from "@/settings/fieldText";
import {
  isJsonObject,
  type FormSchema,
  type UiSchema,
} from "@/settings/formTypes";
import { orderedKeys, uiOptions } from "@/settings/uiSchema";
import { useFormContext } from "./context";
import DictFields from "./DictFields.vue";
import SchemaField from "./SchemaField.vue";

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings", "config/groups"]);
const form = useFormContext();

const value = computed<Record<string, unknown>>(() =>
  isJsonObject(props.modelValue) ? props.modelValue : {},
);
const uiFor = (key: string) => (props.ui[key] as UiSchema | undefined) ?? {};

type Block = { key: string; title?: string; fields: string[] };

/** A group stands where its first field would. */
function blocks(fields: string[]): Block[] {
  const groups = Object.entries(
    (props.ui["ui:groups"] as Record<string, string[]> | undefined) ?? {},
  );
  const result: Block[] = [];
  for (const field of fields) {
    const group = groups.find(([, members]) => members.includes(field));
    if (!group) {
      result.push({ key: field, fields: [field] });
    } else if (!result.some((block) => block.key === `group-${group[0]}`)) {
      const scope = form.value.level === "camera" ? "cameras" : "global";
      const key = `${form.value.section}.${scope}.${group[0]}`;
      result.push({
        key: `group-${group[0]}`,
        title: i18next.exists(key, { ns: "config/groups" })
          ? t(`config/groups:${key}`)
          : humanizeKey(group[0]),
        fields: group[1].filter((member) => fields.includes(member)),
      });
    }
  }
  return result;
}

const visible = computed(() =>
  orderedKeys(props.schema, props.ui).filter(
    (key) => uiFor(key)["ui:widget"] !== "hidden",
  ),
);
const isAdvanced = (key: string) => uiOptions(uiFor(key)).advanced === true;
const regular = computed(() =>
  blocks(visible.value.filter((key) => !isAdvanced(key))),
);
const advancedKeys = computed(() => visible.value.filter(isAdvanced));
const advanced = computed(() => blocks(advancedKeys.value));
const advancedModified = computed(() =>
  advancedKeys.value.some((key) => {
    const path = [...props.path, key];
    return !isEqual(get(form.value.data, path), get(form.value.baseline, path));
  }),
);
const showAdvanced = shallowRef(advancedModified.value);
watch(advancedModified, (modified) => {
  if (modified) showAdvanced.value = true;
});

function update(key: string, next: unknown) {
  const updated = { ...value.value, [key]: next };
  if (next === undefined) delete updated[key];
  emit("update:modelValue", updated);
}
</script>

<template>
  <div class="object-fields">
    <template
      v-for="part in [
        { name: 'regular', blocks: regular },
        { name: 'advanced', blocks: advanced },
      ]"
      :key="part.name"
    >
      <DictFields
        v-if="
          part.name === 'advanced' &&
          typeof schema.additionalProperties === 'object'
        "
        :path="path"
        :schema="schema"
        :ui="ui"
        :model-value="value"
        @update:model-value="emit('update:modelValue', $event)"
      />
      <button
        v-if="part.name === 'advanced' && advancedKeys.length > 0"
        type="button"
        class="object-fields__more"
        :aria-expanded="showAdvanced"
        @click="showAdvanced = !showAdvanced"
      >
        <ChevronRight :size="16" aria-hidden="true" />
        {{
          t(
            path.length === 0
              ? "configForm.advancedSettingsCount"
              : "configForm.advancedCount",
            { count: advancedKeys.length },
          )
        }}
      </button>
      <template v-if="part.name === 'regular' || showAdvanced">
        <component
          :is="block.title ? 'section' : 'div'"
          v-for="block in part.blocks"
          :key="block.key"
          :class="{ 'object-fields__group': block.title }"
        >
          <h3 v-if="block.title">{{ block.title }}</h3>
          <SchemaField
            v-for="key in block.fields"
            :key="key"
            :path="[...path, key]"
            :schema="schema.properties?.[key] ?? {}"
            :ui="uiFor(key)"
            :model-value="value[key]"
            :required="schema.required?.includes(key)"
            @update:model-value="update(key, $event)"
          />
        </component>
      </template>
    </template>
  </div>
</template>

<style scoped>
.object-fields {
  display: grid;
  gap: 22px;
  min-inline-size: 0;
}

.object-fields__group {
  display: grid;
  gap: 22px;
  padding: 14px 16px 18px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--bg-elevated);

  h3 {
    padding-block-end: 12px;
    border-block-end: 1px solid var(--glass-border);
    font-size: var(--text-base);
    font-weight: 600;
  }
}

.object-fields__more {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  justify-self: start;
  padding-block: 6px;
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--text-secondary);

  &:hover {
    color: var(--text-primary);
  }

  svg {
    transition: rotate var(--dur);
  }

  &[aria-expanded="true"] svg {
    rotate: 90deg;
  }
}
</style>
