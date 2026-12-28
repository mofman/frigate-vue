<script setup lang="ts">
/** Info button listing the exact fields and values a save would write. */
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import type { PendingChange } from "@/settings/sectionForm";
import { maskCredentialsDeep } from "@/utils/credentialMask";
import InfoTip from "@/components/ui/InfoTip.vue";

defineProps<{ changes: PendingChange[] }>();
const { t } = useT(["views/settings"]);
const settings = useSettings();

function format(value: unknown): string {
  if (value === "") return t("saveAllPreview.value.reset");
  const shown = maskCredentialsDeep(value);
  return typeof shown === "string" ? shown : JSON.stringify(shown, null, 2);
}
</script>

<template>
  <InfoTip :label="t('saveAllPreview.triggerLabel')">
    <strong>{{ t("saveAllPreview.title") }}</strong>
    <p v-if="changes.length === 0">{{ t("saveAllPreview.empty") }}</p>
    <dl
      v-for="change in changes"
      :key="`${change.cameraName}-${change.profileName}-${change.fieldPath}`"
      class="changes-preview"
    >
      <dt>{{ t("saveAllPreview.scope.label") }}</dt>
      <dd>
        {{
          change.cameraName
            ? t("saveAllPreview.scope.camera", {
                cameraName: change.cameraName,
              })
            : t("saveAllPreview.scope.global")
        }}
      </dd>
      <template v-if="change.profileName">
        <dt>{{ t("saveAllPreview.profile.label") }}</dt>
        <dd>{{ settings.profileLabel(change.profileName) }}</dd>
      </template>
      <dt>{{ t("saveAllPreview.field.label") }}</dt>
      <dd class="mono">{{ change.fieldPath }}</dd>
      <dt>{{ t("saveAllPreview.value.label") }}</dt>
      <dd class="mono">{{ format(change.value) }}</dd>
    </dl>
  </InfoTip>
</template>

<style scoped>
.changes-preview {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 2px 12px;
  padding: 8px 10px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-xs);
  font-size: var(--text-sm);

  dt {
    color: var(--text-tertiary);
  }

  dd {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
}
</style>
