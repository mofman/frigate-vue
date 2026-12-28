<script setup lang="ts">
/** List of short strings shown as removable chips. */
import { computed, shallowRef } from "vue";
import { X } from "@lucide/vue";
import { useT } from "@/composables/useT";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["common", "views/app"]);

const text = shallowRef("");
const tags = computed(() =>
  Array.isArray(props.modelValue) ? (props.modelValue as string[]) : [],
);

function add() {
  const tag = text.value.trim();
  text.value = "";
  if (tag && !tags.value.includes(tag)) {
    emit("update:modelValue", [...tags.value, tag]);
  }
}

const remove = (tag: string) =>
  emit(
    "update:modelValue",
    tags.value.filter((item) => item !== tag),
  );

function onBackspace() {
  const last = tags.value.at(-1);
  if (text.value === "" && last !== undefined) remove(last);
}
</script>

<template>
  <div class="tags-input">
    <ul v-if="tags.length > 0">
      <li v-for="tag in tags" :key="tag">
        {{ tag }}
        <button
          type="button"
          :disabled="disabled"
          :aria-label="t('views/app:settings.remove', { name: tag })"
          @click="remove(tag)"
        >
          <X :size="12" />
        </button>
      </li>
    </ul>
    <input
      :id="id"
      v-model="text"
      class="control"
      type="text"
      :disabled="disabled"
      :placeholder="t('views/app:settings.addItem')"
      :aria-label="label"
      @keydown.enter.prevent="add"
      @keydown.backspace="onBackspace"
      @blur="add"
    />
  </div>
</template>

<style scoped>
.tags-input {
  display: grid;
  gap: 8px;

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  li {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 4px 3px 10px;
    border-radius: var(--radius-pill);
    background: var(--bg-hover);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  button {
    display: grid;
    place-items: center;
    inline-size: 20px;
    block-size: 20px;
    border-radius: 50%;
    color: var(--text-tertiary);

    &:hover:not(:disabled) {
      background: var(--bg-surface);
      color: var(--text-primary);
    }
  }
}
</style>
