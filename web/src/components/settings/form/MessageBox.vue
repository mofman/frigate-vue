<script setup lang="ts">
/** Coloured note above a form or beside a field. */
import { CircleAlert, Info, TriangleAlert } from "@lucide/vue";
import DocsLink from "../DocsLink.vue";

defineProps<{ severity: "info" | "warning" | "error"; docs?: string }>();
const icons = { info: Info, warning: TriangleAlert, error: CircleAlert };
</script>

<template>
  <div
    class="message-box"
    :class="`is-${severity}`"
    :role="severity === 'error' ? 'alert' : 'note'"
  >
    <component :is="icons[severity]" :size="16" aria-hidden="true" />
    <div>
      <slot />
      <DocsLink v-if="docs" :path="docs" />
    </div>
  </div>
</template>

<style scoped>
.message-box {
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in srgb, var(--tone) 35%, transparent);
  background: color-mix(in srgb, var(--tone) 9%, transparent);
  font-size: var(--text-md);
  line-height: 1.5;
  color: var(--text-secondary);

  &.is-info {
    --tone: var(--accent);
  }

  &.is-warning {
    --tone: var(--warning);
  }

  &.is-error {
    --tone: var(--danger);
  }

  > svg {
    flex-shrink: 0;
    margin-block-start: 2px;
    color: var(--tone);
  }
}
</style>
