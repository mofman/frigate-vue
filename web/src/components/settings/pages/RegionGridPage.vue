<script setup lang="ts">
/** What a camera has learned about object sizes, and starting it over. */
import { shallowRef } from "vue";
import { baseUrl } from "@/api/baseUrl";
import { http } from "@/api/http";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import AppButton from "@/components/ui/AppButton.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import PagePanel from "../PagePanel.vue";

const { t } = useT(["views/settings"]);
const settings = useSettings();
const confirming = shallowRef(false);
const busy = shallowRef(false);
const version = shallowRef(Date.now());

async function clear() {
  busy.value = true;
  try {
    await http.delete(`${settings.camera}/region_grid`);
    version.value = Date.now();
    settings.toastRestart(t("maintenance.regionGrid.restartRequired"));
  } catch {
    showToast(t("maintenance.regionGrid.clearError"), "error");
  } finally {
    busy.value = false;
    confirming.value = false;
  }
}
</script>

<template>
  <PagePanel
    :title="t('maintenance.regionGrid.title')"
    :description="t('maintenance.regionGrid.desc')"
  >
    <template #actions>
      <AppButton
        variant="danger"
        :disabled="!settings.camera || busy"
        @click="confirming = true"
        >{{ t("maintenance.regionGrid.clear") }}</AppButton
      >
    </template>
    <img
      v-if="settings.camera"
      :src="`${baseUrl}api/${settings.camera}/grid.jpg?cache=${version}`"
      :alt="t('maintenance.regionGrid.title')"
    />
    <ConfirmDialog
      v-model:open="confirming"
      :title="t('maintenance.regionGrid.clearConfirmTitle')"
      :text="t('maintenance.regionGrid.clearConfirmDesc')"
      :confirm-label="t('maintenance.regionGrid.clear')"
      :busy="busy"
      @confirm="clear"
    />
  </PagePanel>
</template>

<style scoped>
img {
  inline-size: 100%;
  min-block-size: 120px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-deep);
}
</style>
