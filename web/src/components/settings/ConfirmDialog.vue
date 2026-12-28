<script setup lang="ts">
/** Yes or no question before something that cannot be undone. */
import { useT } from "@/composables/useT";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";

withDefaults(
  defineProps<{
    title: string;
    text: string;
    confirmLabel: string;
    tone?: "danger" | "primary";
    busy?: boolean;
  }>(),
  { tone: "danger", busy: false },
);
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ confirm: [] }>();
const { t } = useT(["common"]);
</script>

<template>
  <AppDialog v-model:open="open" :title="title">
    <p class="confirm-dialog__text">{{ text }}</p>
    <slot />
    <template #actions>
      <AppButton @click="open = false">{{ t("button.cancel") }}</AppButton>
      <AppButton :variant="tone" :disabled="busy" @click="emit('confirm')">{{
        confirmLabel
      }}</AppButton>
    </template>
  </AppDialog>
</template>

<style scoped>
.confirm-dialog__text {
  font-size: var(--text-base);
  line-height: 1.6;
  color: var(--text-secondary);
}
</style>
