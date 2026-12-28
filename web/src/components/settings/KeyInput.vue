<script setup lang="ts">
/**
 * Name of an entry in a list. A change counts as soon as the name is free, so
 * typing through a name another entry uses does not merge the two.
 */
import { shallowRef, watch } from "vue";

const props = defineProps<{
  id?: string;
  label: string;
  value: string;
  placeholder?: string;
  disabled?: boolean;
  isTaken: (name: string) => boolean;
}>();
const emit = defineEmits<{ rename: [name: string] }>();

const text = shallowRef(props.value);
const isFree = (name: string) =>
  name !== "" && (name === props.value || !props.isTaken(name));

watch(
  () => props.value,
  (value) => {
    if (text.value.trim() !== value) text.value = value;
  },
);

function onInput(event: Event) {
  text.value = (event.target as HTMLInputElement).value;
  const name = text.value.trim();
  if (isFree(name) && name !== props.value) emit("rename", name);
}
</script>

<template>
  <input
    :id="id"
    class="control"
    type="text"
    :value="text"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-label="label"
    :aria-invalid="!isFree(text.trim())"
    @input="onInput"
    @blur="text = value"
  />
</template>
