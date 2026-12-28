<script setup lang="ts">
/** Pick any number of labels, zones or modes from a list of switches. */
import { computed, shallowRef } from "vue";
import { ChevronRight } from "@lucide/vue";
import { useQuery } from "@/api/query";
import { i18nVersion } from "@/i18n";
import { useT } from "@/composables/useT";
import { switchLists, type SwitchListKind } from "@/settings/switchLists";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import { useFormContext, type WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings", "objects", "audio"]);
const form = useFormContext();

const kind = computed(() => props.options.widget as SwitchListKind);
const list = computed(() => switchLists[kind.value]);
const { data: audioLabels } = useQuery<Record<string, string>>(
  () => (kind.value === "audioLabels" ? "audio_labels" : null),
  { staleTime: Infinity, revalidateOnFocus: false },
);

const selected = computed<string[]>(() => {
  const value = props.modelValue;
  if (Array.isArray(value)) return value as string[];
  return typeof value === "string" && value.trim() ? [value.trim()] : [];
});
const open = shallowRef(selected.value.length > 0);
const search = shallowRef("");
const custom = shallowRef<string[]>([]);
const customText = shallowRef("");

const all = computed(() => {
  void i18nVersion.value;
  const values = new Set([
    ...list.value.values(form.value, Object.values(audioLabels.value ?? {})),
    ...custom.value,
  ]);
  const items = [...values].map((value) => ({
    value,
    label: list.value.label(value, form.value, t),
  }));
  return list.value.keepOrder
    ? items
    : items.sort((a, b) => a.label.localeCompare(b.label));
});
const visible = computed(() => {
  const term = search.value.trim().toLowerCase();
  return all.value.filter((item) => item.label.toLowerCase().includes(term));
});

function toggle(value: string, on: boolean) {
  emit(
    "update:modelValue",
    on
      ? [...selected.value, value]
      : selected.value.filter((item) => item !== value),
  );
}

function addCustom() {
  const value = customText.value.trim().toLowerCase();
  customText.value = "";
  if (!value || all.value.some((item) => item.value === value)) return;
  custom.value = [...custom.value, value];
  toggle(value, true);
}
</script>

<template>
  <div class="switch-list">
    <button
      type="button"
      class="switch-list__summary"
      :aria-expanded="open"
      :aria-label="`${label}: ${t(`configForm.${kind}.summary`, { count: selected.length })}`"
      @click="open = !open"
    >
      <ChevronRight :size="16" aria-hidden="true" />
      {{ t(`configForm.${kind}.summary`, { count: selected.length }) }}
    </button>
    <div v-if="open" class="switch-list__panel">
      <p v-if="all.length === 0 && !list.allowCustom">
        {{ t(`configForm.${kind}.empty`) }}
      </p>
      <input
        v-if="list.search && all.length > 0"
        v-model="search"
        class="control"
        type="search"
        :placeholder="t('configForm.searchPlaceholder')"
        :aria-label="t('configForm.searchPlaceholder')"
      />
      <div class="switch-list__items">
        <ToggleSwitch
          v-for="item in visible"
          :key="item.value"
          :label="item.label"
          :model-value="selected.includes(item.value)"
          :disabled="disabled"
          @update:model-value="toggle(item.value, $event)"
        />
      </div>
      <input
        v-if="list.allowCustom && !disabled"
        v-model="customText"
        class="control"
        type="text"
        :placeholder="t('configForm.addCustomLabel')"
        :aria-label="t('configForm.addCustomLabel')"
        @keydown.enter.prevent="addCustom"
        @blur="addCustom"
      />
    </div>
  </div>
</template>

<style scoped>
.switch-list__summary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-block-size: 36px;
  color: var(--text-secondary);
  font-size: var(--text-md);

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

.switch-list__panel {
  display: grid;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-base);

  p {
    padding: 4px 8px;
    color: var(--text-tertiary);
    font-size: var(--text-md);
  }
}

.switch-list__items {
  max-block-size: 260px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* the page itself scrolls on phones, a second scroller would fight it */
@media (max-width: 768px) {
  .switch-list__items {
    max-block-size: none;
  }
}
</style>
