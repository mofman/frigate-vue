<script setup lang="ts">
/** Card around the fields of a nested object, collapsible by its header. */
import { shallowRef, watch } from "vue";
import { ChevronRight } from "@lucide/vue";
import DocsLink from "../DocsLink.vue";
import FieldMarks from "./FieldMarks.vue";

const props = defineProps<{
  title: string;
  description?: string;
  docs?: string;
  modified?: boolean;
  needsRestart?: boolean;
  collapsible?: boolean;
  defaultOpen?: boolean;
}>();
const open = shallowRef(
  !props.collapsible || props.defaultOpen || props.modified,
);
// an edit made elsewhere, eg by undo or a linked field, should be visible
watch(
  () => props.modified,
  (modified) => {
    if (modified) open.value = true;
  },
);
</script>

<template>
  <section class="field-card">
    <header>
      <h3 :class="{ 'is-modified': modified }">
        <button
          v-if="collapsible"
          type="button"
          :aria-expanded="open"
          @click="open = !open"
        >
          <ChevronRight :size="16" aria-hidden="true" />
          {{ title }}
        </button>
        <template v-else>{{ title }}</template>
        <FieldMarks :needs-restart="needsRestart ?? false" />
        <span class="field-card__actions"><slot name="actions" /></span>
      </h3>
      <p v-if="description">{{ description }}</p>
      <DocsLink v-if="docs" :path="docs" />
    </header>
    <div v-if="open" class="field-card__body"><slot /></div>
  </section>
</template>

<style scoped>
.field-card {
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--bg-elevated);

  header {
    display: grid;
    gap: 4px;
    padding: 14px 16px;
  }

  h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--text-base);
    font-weight: 600;

    &.is-modified {
      color: var(--warning);
    }
  }

  h3 button[aria-expanded] {
    display: flex;
    align-items: center;
    gap: 8px;
    font: inherit;
    text-align: start;
    color: inherit;

    svg {
      flex-shrink: 0;
      color: var(--text-tertiary);
      transition: rotate var(--dur);
    }

    &[aria-expanded="true"] svg {
      rotate: 90deg;
    }
  }

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }
}

.field-card__actions {
  margin-inline-start: auto;
}

.field-card__body {
  display: grid;
  gap: 22px;
  padding: 4px 16px 18px;
}
</style>
