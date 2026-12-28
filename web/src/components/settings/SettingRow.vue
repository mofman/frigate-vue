<script setup lang="ts">
/** Name and explanation on one side, any control on the other. */
import DocsLink from "./DocsLink.vue";

defineProps<{
  label: string;
  description?: string;
  docs?: string;
  /** id of the control the name belongs to */
  for?: string;
}>();
</script>

<template>
  <div class="setting-row">
    <div>
      <component :is="$props.for ? 'label' : 'strong'" :for="$props.for">{{
        label
      }}</component>
      <p v-if="description">{{ description }}</p>
      <DocsLink v-if="docs" :path="docs" />
    </div>
    <div class="setting-row__control"><slot /></div>
  </div>
</template>

<style scoped>
.setting-row {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  gap: 8px 32px;
  align-items: start;

  label,
  strong {
    font-size: var(--text-base);
    font-weight: 500;
  }

  p {
    margin-block-start: 4px;
    font-size: var(--text-sm);
    line-height: 1.5;
    white-space: pre-line;
    color: var(--text-tertiary);
  }

  @container page-panel (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.setting-row__control {
  max-inline-size: 28rem;
}
</style>
