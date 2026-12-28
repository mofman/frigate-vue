<script setup lang="ts">
/**
 * Url of a camera stream. The config hides its credentials, so the real url
 * is looked up and shown only while the field is being used.
 */
import { computed, shallowRef } from "vue";
import { isEqual } from "lodash-es";
import { Eye, EyeOff } from "@lucide/vue";
import { useQuery } from "@/api/query";
import { useT } from "@/composables/useT";
import {
  hasCredentials,
  isMaskedPath,
  maskCredentials,
} from "@/utils/credentialMask";
import { useFormContext, type WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["common"]);
const form = useFormContext();

type Input = { path?: string; roles?: string[] };
type RawPaths = {
  cameras?: Record<string, { ffmpeg?: { inputs?: Input[] } }>;
};
const { data: raw } = useQuery<RawPaths>(
  () => (form.value.cameraName ? "config/raw_paths" : null),
  { revalidateOnFocus: false },
);

const value = computed(() => String(props.modelValue ?? ""));
// matched by url, with the roles breaking a tie, as the backend does on save;
// by position a deleted input would reveal another one's credentials
const real = computed(() => {
  if (!isMaskedPath(value.value)) return value.value;
  const inputs =
    raw.value?.cameras?.[form.value.cameraName ?? ""]?.ffmpeg?.inputs ?? [];
  const all = form.value.data.inputs as Input[] | undefined;
  const roles = all?.[Number(props.path[1])]?.roles;
  let found = inputs.filter(
    (input) => input.path && maskCredentials(input.path) === value.value,
  );
  if (new Set(found.map((input) => input.path)).size > 1) {
    found = found.filter((input) => isEqual(input.roles, roles));
  }
  const paths = new Set(found.map((input) => input.path));
  return paths.size === 1 ? [...paths][0] : undefined;
});

const revealed = shallowRef(false);
const isSecret = computed(() => hasCredentials(value.value));
const shown = computed(() => {
  const path = real.value ?? value.value;
  return isSecret.value && !revealed.value ? maskCredentials(path) : path;
});
const revealLabel = computed(() =>
  t(revealed.value ? "label.hide" : "label.show", { item: props.label }),
);
</script>

<template>
  <div class="camera-path" :class="{ 'is-secret': isSecret }">
    <input
      :id="id"
      class="control mono"
      type="text"
      spellcheck="false"
      autocomplete="off"
      :aria-label="label"
      :value="shown"
      :disabled="disabled"
      @focus="revealed = real !== undefined"
      @blur="revealed = false"
      @input="
        emit(
          'update:modelValue',
          ($event.target as HTMLInputElement).value || undefined,
        )
      "
    />
    <!-- mousedown would take the focus from the field, which hides the url -->
    <button
      v-if="isSecret"
      type="button"
      :disabled="disabled || real === undefined"
      :aria-label="revealLabel"
      :title="revealLabel"
      @mousedown.prevent
      @click="revealed = !revealed"
    >
      <EyeOff v-if="revealed" :size="16" />
      <Eye v-else :size="16" />
    </button>
  </div>
</template>

<style scoped>
.camera-path {
  position: relative;

  &.is-secret .control {
    padding-inline-end: 36px;
  }

  button {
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
}
</style>
