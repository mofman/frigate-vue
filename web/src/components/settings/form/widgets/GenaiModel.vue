<script setup lang="ts">
/** Model of a GenAI provider, with the list the provider itself offers. */
import { computed, shallowRef, watch } from "vue";
import { get } from "lodash-es";
import { RefreshCw } from "@lucide/vue";
import { http } from "@/api/http";
import { useT } from "@/composables/useT";
import IconButton from "@/components/ui/IconButton.vue";
import ComboInput from "../../ComboInput.vue";
import { setFieldValue, useFormContext, type WidgetProps } from "../context";
import { useGenaiProvider } from "../useGenaiProvider";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const form = useFormContext();
const { name, entry, saved, info } = useGenaiProvider(() => props.path);

type Probe =
  { success: true; models: string[] } | { success: false; message: string };

const probed = shallowRef<string[]>();
const probing = shallowRef(false);
const result = shallowRef<{ ok: boolean; text: string }>();
const options = computed(() =>
  (probed.value ?? info.value?.models ?? []).map((value) => ({ value })),
);

// asks with the values in the form, which may not have been saved yet
async function probe() {
  probing.value = true;
  result.value = undefined;
  try {
    const reply = await http.post<Probe>("genai/probe", {
      provider: entry.value?.provider,
      name: name.value,
      api_key: entry.value?.api_key ?? null,
      base_url: entry.value?.base_url ?? null,
      provider_options: entry.value?.provider_options ?? {},
    });
    probed.value = reply.success ? reply.models : [];
    result.value = {
      ok: reply.success,
      text: reply.success
        ? t("configForm.genaiModel.fetchedModels")
        : reply.message,
    };
  } catch {
    probed.value = undefined;
    result.value = { ok: false, text: t("configForm.genaiModel.probeFailed") };
  } finally {
    probing.value = false;
  }
}

// a model belongs to its provider, unless both are back to what was saved
watch(
  () => entry.value?.provider,
  (provider) => {
    probed.value = undefined;
    result.value = undefined;
    const model = get(form.value.data, [...props.path]);
    if (provider === saved.value?.provider && model === saved.value?.model) {
      return;
    }
    if (model) setFieldValue(form.value, props.path, "");
  },
);
</script>

<template>
  <div class="genai-model">
    <ComboInput
      :id="id"
      :label="label"
      :model-value="String(modelValue ?? '')"
      :options="options"
      :placeholder="t('configForm.genaiModel.placeholder')"
      :empty-text="t('configForm.genaiModel.noModels')"
      :disabled="disabled"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <IconButton
      :label="t('configForm.genaiModel.refresh')"
      :disabled="disabled || probing || !entry?.provider"
      @click="probe"
    >
      <RefreshCw :class="{ 'is-spinning': probing }" />
    </IconButton>
    <p v-if="result" :class="{ 'is-error': !result.ok }" role="status">
      {{ result.text }}
    </p>
  </div>
</template>

<style scoped>
.genai-model {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 6px;
  align-items: center;

  p {
    grid-column: 1 / -1;
    font-size: var(--text-sm);
    color: var(--success);

    &.is-error {
      color: var(--danger);
    }
  }
}

.is-spinning {
  animation: genai-spin 1s linear infinite;
}

@keyframes genai-spin {
  to {
    rotate: 360deg;
  }
}
</style>
