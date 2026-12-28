<script setup lang="ts">
/** Sticky row under a page with its unsaved state and actions. */
import { useT } from "@/composables/useT";
import type { PendingChange } from "@/settings/sectionForm";
import AppButton from "@/components/ui/AppButton.vue";
import ChangesPreview from "./ChangesPreview.vue";

defineProps<{
  dirty: boolean;
  saving: boolean;
  /** why saving is blocked, eg the first field error */
  problem?: string;
  changes?: PendingChange[];
}>();
const emit = defineEmits<{ save: []; undo: [] }>();
const { t } = useT(["common", "views/settings"]);
</script>

<template>
  <footer class="save-bar">
    <div v-if="dirty" class="save-bar__status">
      <span :class="{ 'is-problem': problem }">{{
        problem ?? t("views/settings:unsavedChanges")
      }}</span>
      <ChangesPreview v-if="changes && !problem" :changes="changes" />
    </div>
    <div class="save-bar__actions">
      <slot v-if="!dirty" />
      <AppButton v-if="dirty" :disabled="saving" @click="emit('undo')">{{
        t("button.undo")
      }}</AppButton>
      <AppButton
        variant="primary"
        :disabled="!dirty || saving || !!problem"
        @click="emit('save')"
        >{{ saving ? t("button.saving") : t("button.save") }}</AppButton
      >
    </div>
  </footer>
</template>

<style scoped>
.save-bar {
  position: sticky;
  inset-block-end: 0;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin-block-start: 28px;
  padding-block: 12px;
  border-block-start: 1px solid var(--glass-border);
  background: var(--bg-deep);
}

.save-bar__status {
  display: flex;
  align-items: center;
  gap: 4px;
  min-inline-size: 0;
  font-size: var(--text-md);
  color: var(--warning);

  .is-problem {
    color: var(--danger);
  }
}

.save-bar__actions {
  display: flex;
  gap: 8px;
  margin-inline-start: auto;
}

@media (max-width: 768px) {
  .save-bar {
    inset-block-end: calc(var(--tabbar-height) + env(safe-area-inset-bottom));
  }
}
</style>
