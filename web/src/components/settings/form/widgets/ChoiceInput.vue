<script setup lang="ts">
/** Plain select for widgets that make up their own list of choices. */
defineProps<{
  id?: string;
  label: string;
  modelValue: string;
  choices: { value: string; label: string; disabled?: boolean }[];
  placeholder?: string;
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>

<template>
  <select
    :id="id"
    class="control"
    :aria-label="label"
    :disabled="disabled"
    :value="modelValue"
    @change="
      emit('update:modelValue', ($event.target as HTMLSelectElement).value)
    "
  >
    <option
      v-if="!choices.some((choice) => choice.value === modelValue)"
      :value="modelValue"
      disabled
    >
      {{ modelValue || placeholder }}
    </option>
    <option
      v-for="choice in choices"
      :key="choice.value"
      :value="choice.value"
      :disabled="choice.disabled"
    >
      {{ choice.label }}
    </option>
  </select>
</template>
