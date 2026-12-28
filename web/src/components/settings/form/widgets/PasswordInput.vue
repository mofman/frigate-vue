<script setup lang="ts">
/**
 * Secret with a reveal button. A saved secret arrives as a placeholder value:
 * it is shown as an empty field with a hint, and stays as is unless typed over.
 */
import { computed, shallowRef } from "vue";
import { Eye, EyeOff } from "@lucide/vue";
import { useT } from "@/composables/useT";
import { REDACTED_CREDENTIAL_SENTINEL } from "@/settings/constants";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["common", "views/app"]);

const revealed = shallowRef(false);
const isSaved = computed(
  () => props.modelValue === REDACTED_CREDENTIAL_SENTINEL,
);
const revealLabel = computed(() =>
  t(revealed.value ? "views/app:settings.hide" : "views/app:settings.show"),
);
</script>

<template>
  <div class="password-input">
    <input
      :id="id"
      class="control"
      :type="revealed ? 'text' : 'password'"
      autocomplete="new-password"
      :value="isSaved ? '' : (modelValue ?? '')"
      :disabled="disabled"
      :placeholder="isSaved ? t('credentialField.savedPlaceholder') : ''"
      :aria-label="label"
      @input="
        emit(
          'update:modelValue',
          ($event.target as HTMLInputElement).value || undefined,
        )
      "
    />
    <button
      type="button"
      class="password-input__reveal"
      :disabled="disabled || isSaved"
      :aria-label="revealLabel"
      :title="revealLabel"
      @click="revealed = !revealed"
    >
      <EyeOff v-if="revealed" :size="16" />
      <Eye v-else :size="16" />
    </button>
  </div>
</template>

<style scoped>
.password-input {
  position: relative;

  .control {
    padding-inline-end: 36px;
  }
}

.password-input__reveal {
  position: absolute;
  inset-block: 0;
  inset-inline-end: 0;
  display: grid;
  place-items: center;
  inline-size: 36px;
  color: var(--text-tertiary);

  &:hover:not(:disabled) {
    color: var(--text-primary);
  }

  &:disabled {
    opacity: 0.4;
  }
}
</style>
