<script setup lang="ts">
/** What a GenAI provider is used for; each role belongs to one provider. */
import { computed, watch } from "vue";
import { useT } from "@/composables/useT";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import { setFieldValue, type WidgetProps } from "../context";
import { useGenaiProvider, type GenaiEntry } from "../useGenaiProvider";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const { form, name, entry, saved, info } = useGenaiProvider(() => props.path);

const ROLES = ["embeddings", "descriptions", "chat", "transcribe"];
const NEEDS = {
  embeddings: "supports_embeddings",
  transcribe: "supports_transcription",
} as const;

const selected = computed(() => [props.modelValue ?? []].flat() as string[]);
const matchesSaved = computed(
  () =>
    !!saved.value &&
    (entry.value?.provider || "") === (saved.value.provider || "") &&
    (entry.value?.model || "") === (saved.value.model || ""),
);

// Nothing known counts as supported, so a role never disappears because the
// provider could not be asked. The provider's own flags describe the saved
// model only.
const unsupported = computed(() =>
  Object.entries(NEEDS)
    .filter(([, need]) => {
      const model = entry.value?.model ?? "";
      const known = info.value?.model_capabilities?.[model]?.[need];
      return !(
        known ??
        (matchesSaved.value ? info.value?.[need] : true) ??
        true
      );
    })
    .map(([role]) => role),
);
const taken = computed(() =>
  Object.entries(form.value.data as Record<string, GenaiEntry>).flatMap(
    ([provider, other]) =>
      provider === name.value ? [] : (other?.roles ?? []),
  ),
);
const roles = computed(() =>
  ROLES.map((role) => ({
    role,
    on: selected.value.includes(role),
  })).filter(({ role, on }) => on || !unsupported.value.includes(role)),
);

// only a choice made here can rule out a role, never late news about the
// saved model
watch([matchesSaved, unsupported], () => {
  if (matchesSaved.value) return;
  const kept = selected.value.filter(
    (role) => !unsupported.value.includes(role),
  );
  if (kept.length < selected.value.length) {
    setFieldValue(form.value, props.path, kept);
  }
});

const toggle = (role: string, on: boolean) =>
  emit(
    "update:modelValue",
    on
      ? [...selected.value, role]
      : selected.value.filter((item) => item !== role),
  );
</script>

<template>
  <div :id="id" class="genai-roles" role="group" :aria-label="label">
    <ToggleSwitch
      v-for="item in roles"
      :key="item.role"
      :label="t(`configForm.genaiRoles.options.${item.role}`)"
      :model-value="item.on"
      :disabled="disabled || (!item.on && taken.includes(item.role))"
      @update:model-value="toggle(item.role, $event)"
    />
  </div>
</template>

<style scoped>
.genai-roles {
  padding: 4px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-base);
}
</style>
