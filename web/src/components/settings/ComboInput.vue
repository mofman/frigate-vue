<script setup lang="ts">
/**
 * Text field with suggestions. Any text is accepted unless `strict`, when
 * only an entry of the list counts.
 */
import { computed, shallowRef, useId, watch } from "vue";
import { Check, ChevronDown } from "@lucide/vue";

export type ComboOption = { value: string; label?: string; hint?: string };

const props = defineProps<{
  id?: string;
  label: string;
  modelValue: string;
  options: ComboOption[];
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  strict?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

const listId = useId();
const open = shallowRef(false);
/** what was typed since the field was entered, until something is picked */
const typed = shallowRef<string>();
const active = shallowRef(-1);

const textOf = (option: ComboOption) => option.label ?? option.value;
const text = computed(() => {
  if (typed.value !== undefined) return typed.value;
  const option = props.options.find((item) => item.value === props.modelValue);
  return option ? textOf(option) : props.modelValue;
});
// everything is listed until typing narrows it, so a filled field still
// shows the alternatives
const matches = computed(() => {
  const term = typed.value?.trim().toLowerCase();
  if (!term) return props.options;
  return props.options.filter((option) =>
    textOf(option).toLowerCase().includes(term),
  );
});
watch(matches, () => (active.value = -1));

function onInput(event: Event) {
  typed.value = (event.target as HTMLInputElement).value;
  open.value = true;
  if (!props.strict) emit("update:modelValue", typed.value.trim());
}

function pick(option: ComboOption) {
  emit("update:modelValue", option.value);
  close();
}

function close() {
  open.value = false;
  typed.value = undefined;
  active.value = -1;
}

function step(by: number) {
  if (!open.value) {
    open.value = true;
    return;
  }
  const count = matches.value.length;
  if (count > 0) active.value = (active.value + by + count) % count;
}

function onEnter(event: KeyboardEvent) {
  const option = matches.value[active.value];
  if (!open.value) return;
  event.preventDefault();
  if (option) pick(option);
  else close();
}

function onEscape(event: KeyboardEvent) {
  if (!open.value) return;
  event.stopPropagation();
  close();
}
</script>

<template>
  <div class="combo-input">
    <input
      :id="id"
      class="control"
      type="text"
      role="combobox"
      autocomplete="off"
      aria-autocomplete="list"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="active >= 0 ? `${listId}-${active}` : undefined"
      :value="text"
      :placeholder="placeholder"
      :disabled="disabled"
      @input="onInput"
      @click="open = true"
      @blur="close"
      @keydown.down.prevent="step(1)"
      @keydown.up.prevent="step(-1)"
      @keydown.enter="onEnter"
      @keydown.esc="onEscape"
    />
    <ChevronDown :size="14" aria-hidden="true" />
    <!-- mousedown would blur the field and close the list before the click -->
    <ul
      v-show="open && (matches.length > 0 || emptyText)"
      :id="listId"
      role="listbox"
      :aria-label="label"
      @mousedown.prevent
    >
      <li
        v-for="(option, index) in matches"
        :id="`${listId}-${index}`"
        :key="option.value"
        role="option"
        :class="{ 'is-active': index === active }"
        :aria-selected="option.value === modelValue"
        @click="pick(option)"
      >
        <span>{{ textOf(option) }}</span>
        <small v-if="option.hint">{{ option.hint }}</small>
        <Check v-if="option.value === modelValue" :size="14" />
      </li>
      <li v-if="matches.length === 0" class="combo-input__empty">
        {{ emptyText }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.combo-input {
  position: relative;

  .control {
    padding-inline-end: 30px;
  }

  > svg {
    position: absolute;
    inset-block-start: 11px;
    inset-inline-end: 10px;
    color: var(--text-tertiary);
    pointer-events: none;
  }

  ul {
    position: absolute;
    inset-block-start: calc(100% + 4px);
    inset-inline: 0;
    z-index: 6;
    max-block-size: 260px;
    overflow-y: auto;
    padding: 4px;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-sm);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-popover);
  }

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 32px;
    padding: 5px 8px;
    border-radius: var(--radius-xs);
    font-size: var(--text-md);
    overflow-wrap: anywhere;

    span {
      flex: 1;
    }

    small {
      color: var(--text-tertiary);
    }

    svg {
      flex-shrink: 0;
      color: var(--accent);
    }

    &[role="option"] {
      cursor: pointer;
    }

    &[role="option"]:hover,
    &.is-active {
      background: var(--bg-hover);
    }
  }

  .combo-input__empty {
    color: var(--text-tertiary);
  }
}
</style>
