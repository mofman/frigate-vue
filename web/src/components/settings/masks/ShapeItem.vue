<script setup lang="ts">
/** A zone or mask in the list, with its switch and actions. */
import { computed } from "vue";
import { Copy, Pencil, Trash2 } from "@lucide/vue";
import { sendWs } from "@/api/ws";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import { formatPoints, shapeTopic, type Shape } from "@/settings/shapes";
import IconButton from "@/components/ui/IconButton.vue";

const props = defineProps<{
  shape: Shape;
  camera: string;
  /** whether it is on right now */
  on: boolean;
  /** a profile is edited, whose shapes cannot be switched live */
  profile?: string;
  disabled: boolean;
}>();
const emit = defineEmits<{
  edit: [];
  remove: [];
  highlight: [active: boolean];
}>();
const { t } = useT(["views/settings", "common"]);

const label = computed(
  () => props.shape.friendlyName ?? props.shape.name.replaceAll("_", " "),
);
const inherited = computed(
  () => !!props.profile && props.shape.source === "base",
);
const switchLabel = computed(() => {
  if (!props.shape.enabledInConfig) return t("masksAndZones.disabledInConfig");
  return t(props.on ? "common:button.disable" : "common:button.enable");
});

const toggle = () =>
  sendWs(
    `${shapeTopic(props.camera, props.shape)}/set`,
    props.on ? "OFF" : "ON",
  );
async function copy() {
  try {
    await navigator.clipboard.writeText(formatPoints(props.shape.points));
    showToast(
      t("masksAndZones.toast.success.copyCoordinates", {
        polyName: label.value,
      }),
      "success",
    );
  } catch {
    // clipboard access is refused outside secure contexts
    showToast(t("masksAndZones.toast.error.copyCoordinatesFailed"), "error");
  }
}
</script>

<template>
  <li
    class="shape-item"
    :class="{ 'is-off': !on, 'is-inherited': inherited }"
    :style="{ '--shape': shape.color }"
    @pointerenter="emit('highlight', true)"
    @pointerleave="emit('highlight', false)"
    @focusin="emit('highlight', true)"
    @focusout="emit('highlight', false)"
  >
    <button
      type="button"
      class="shape-item__switch"
      :aria-label="`${switchLabel}: ${label}`"
      :aria-pressed="on"
      :title="switchLabel"
      :disabled="disabled || !!profile || !shape.enabledInConfig"
      @click="toggle"
    />
    <span class="shape-item__name">
      {{ label }}
      <small v-if="inherited">{{ t("masksAndZones.profileBase") }}</small>
      <small v-else-if="shape.source === 'override'">{{
        t("masksAndZones.profileOverride")
      }}</small>
    </span>
    <IconButton
      size="sm"
      :label="t('common:button.copyCoordinates')"
      @click="copy"
      ><Copy
    /></IconButton>
    <IconButton
      size="sm"
      :label="t('common:button.edit')"
      :disabled="disabled"
      @click="emit('edit')"
      ><Pencil
    /></IconButton>
    <IconButton
      v-if="!inherited"
      size="sm"
      :label="t('common:button.delete')"
      :disabled="disabled"
      @click="emit('remove')"
      ><Trash2
    /></IconButton>
  </li>
</template>

<style scoped>
.shape-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border-radius: var(--radius-sm);

  &:hover {
    background: color-mix(in srgb, var(--shape) 18%, transparent);
  }

  &.is-inherited .shape-item__name {
    opacity: 0.6;
  }
}

.shape-item__switch {
  flex-shrink: 0;
  inline-size: 18px;
  block-size: 18px;
  margin-inline: 4px 8px;
  border: 2px solid var(--shape);
  border-radius: 5px;
  background: var(--shape);

  .is-off & {
    background: transparent;
  }
}

.shape-item__name {
  flex: 1;
  min-inline-size: 0;
  overflow-wrap: anywhere;
  font-size: var(--text-md);

  &::first-letter {
    text-transform: uppercase;
  }

  .is-off & {
    color: var(--text-tertiary);
  }

  small {
    color: var(--text-tertiary);
  }
}
</style>
