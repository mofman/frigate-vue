<script setup lang="ts">
/** Starts building the search index again from every tracked object. */
import { shallowRef } from "vue";
import { errorMessage, http } from "@/api/http";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import AppButton from "@/components/ui/AppButton.vue";
import ConfirmDialog from "../../ConfirmDialog.vue";

const { t } = useT(["views/settings"]);
const TEXT = "enrichments.semanticSearch.reindexNow";
const confirming = shallowRef(false);
const busy = shallowRef(false);

async function reindex() {
  busy.value = true;
  try {
    await http.put("reindex");
    showToast(t(`${TEXT}.success`), "success");
  } catch (error) {
    showToast(
      t(`${TEXT}.error`, { errorMessage: errorMessage(error) }),
      "error",
    );
  } finally {
    busy.value = false;
    confirming.value = false;
  }
}
</script>

<template>
  <div class="reindex">
    <AppButton size="sm" :disabled="busy" @click="confirming = true">{{
      t(`${TEXT}.label`)
    }}</AppButton>
    <p>{{ t(`${TEXT}.desc`) }}</p>
    <ConfirmDialog
      v-model:open="confirming"
      tone="primary"
      :title="t(`${TEXT}.confirmTitle`)"
      :text="t(`${TEXT}.confirmDesc`).replace(/<[^>]+>/g, '')"
      :confirm-label="t(`${TEXT}.confirmButton`)"
      :busy="busy"
      @confirm="reindex"
    />
  </div>
</template>

<style scoped>
.reindex {
  display: grid;
  justify-items: start;
  gap: 8px;

  > p {
    max-inline-size: 70ch;
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }
}
</style>
