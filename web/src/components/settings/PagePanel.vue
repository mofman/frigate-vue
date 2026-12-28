<script setup lang="ts">
/** Heading, explanation and body shared by the hand-built settings pages. */
import DocsLink from "./DocsLink.vue";

defineProps<{ title: string; description?: string; docs?: string }>();
</script>

<template>
  <article class="page-panel">
    <header>
      <div>
        <h2>{{ title }}</h2>
        <p v-if="description">{{ description }}</p>
        <DocsLink v-if="docs" :path="docs" />
      </div>
      <div v-if="$slots.actions" class="page-panel__actions">
        <slot name="actions" />
      </div>
    </header>
    <slot />
  </article>
</template>

<style scoped>
.page-panel {
  display: grid;
  gap: 22px;
  max-inline-size: 64rem;
  padding-block-end: 32px;
  container: page-panel / inline-size;

  > header {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    justify-content: space-between;
    gap: 12px 24px;

    > div:first-child {
      flex: 1 1 20rem;
    }
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  header p {
    max-inline-size: 75ch;
    margin-block-start: 4px;
    font-size: var(--text-md);
    line-height: 1.5;
    color: var(--text-tertiary);
  }
}

.page-panel__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
