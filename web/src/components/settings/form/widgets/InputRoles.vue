<script setup lang="ts">
/** What a camera stream is used for; each role belongs to one stream. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import { useFormContext, type WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const form = useFormContext();

const ROLES = ["detect", "record", "record_sub", "audio"];
// one stream recorded twice would only store the same video again
const CONFLICTS: Record<string, string> = {
  record: "record_sub",
  record_sub: "record",
};

const selected = computed(() => [props.modelValue ?? []].flat() as string[]);
const usedElsewhere = computed(() => {
  const inputs = (form.value.data.inputs ?? []) as { roles?: string[] }[];
  return inputs.flatMap((input, index) =>
    index === props.path[1] ? [] : (input.roles ?? []),
  );
});
const roles = computed(() =>
  ROLES.map((role) => {
    const on = selected.value.includes(role);
    const inUse = !on && usedElsewhere.value.includes(role);
    const conflicts = !on && selected.value.includes(CONFLICTS[role] ?? "");
    return {
      role,
      on,
      hint: inUse
        ? t("configForm.inputRoles.roleInUse")
        : conflicts
          ? t("configForm.inputRoles.recordSubConflict")
          : undefined,
    };
  }),
);

const toggle = (role: string, on: boolean) =>
  emit(
    "update:modelValue",
    on
      ? [...selected.value, role]
      : selected.value.filter((item) => item !== role),
  );
</script>

<template>
  <div :id="id" class="input-roles" role="group" :aria-label="label">
    <div v-for="item in roles" :key="item.role">
      <ToggleSwitch
        :label="t(`configForm.inputRoles.options.${item.role}`)"
        :model-value="item.on"
        :disabled="disabled || !!item.hint"
        @update:model-value="toggle(item.role, $event)"
      />
      <p v-if="item.hint">{{ item.hint }}</p>
    </div>
  </div>
</template>

<style scoped>
.input-roles {
  padding: 4px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-base);

  p {
    padding: 0 10px 6px;
    font-size: var(--text-sm);
    color: var(--text-tertiary);
  }
}
</style>
