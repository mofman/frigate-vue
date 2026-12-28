<script setup lang="ts">
/** The exact analytics report, built only when asked for. */
import { shallowRef } from "vue";
import { ChevronRight } from "@lucide/vue";
import { useQuery } from "@/api/query";
import { useT } from "@/composables/useT";
import AppButton from "@/components/ui/AppButton.vue";
import LoadingSpinner from "@/components/ui/LoadingSpinner.vue";

const { t } = useT(["views/settings"]);
const open = shallowRef(false);
const { data, error } = useQuery<object>(
  () => (open.value ? "analytics/preview" : null),
  { revalidateOnFocus: false },
);
</script>

<template>
  <div class="analytics-preview">
    <AppButton size="sm" :aria-expanded="open" @click="open = !open">
      <template #icon><ChevronRight :class="{ 'is-open': open }" /></template>
      {{ t("analyticsPreview.show") }}
    </AppButton>
    <p>{{ t("analyticsPreview.desc") }}</p>
    <template v-if="open">
      <p v-if="error" role="alert">{{ t("analyticsPreview.error") }}</p>
      <pre v-else-if="data" class="mono" data-testid="analytics-preview">{{
        JSON.stringify(data, null, 2)
      }}</pre>
      <LoadingSpinner v-else />
    </template>
  </div>
</template>

<style scoped>
.analytics-preview {
  display: grid;
  justify-items: start;
  gap: 8px;

  p {
    font-size: var(--text-sm);
    color: var(--text-tertiary);

    &[role="alert"] {
      color: var(--danger);
    }
  }

  pre {
    inline-size: 100%;
    max-block-size: 400px;
    overflow: auto;
    padding: 12px;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-sm);
    background: var(--bg-deep);
    font-size: var(--text-sm);
  }
}

.is-open {
  rotate: 90deg;
}
</style>
