<script setup lang="ts">
/** Hardware a model runs on, its units, and how many detectors to start. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import type { DetectionHardware } from "@/types/hardware";
import {
  hardwareForDevices,
  resolveUnitDevice,
} from "@/utils/detectionHardware";
import { MAX_DETECTORS, recommendedDetectorCount } from "@/utils/setupConfig";
import ChoiceInput from "../widgets/ChoiceInput.vue";

const props = defineProps<{
  idPrefix: string;
  hardware?: DetectionHardware[];
  devices: string[];
  /** devices other models use, with the name of that model's scene */
  claimed: Record<string, string>;
  cameraCount: number;
  disabled: boolean;
}>();
const emit = defineEmits<{ change: [devices: string[]] }>();
const { t } = useT(["views/settings"]);

const selected = computed(() =>
  hardwareForDevices(props.hardware ?? [], props.devices),
);
const recommended = computed(() => recommendedDetectorCount(props.cameraCount));
/** the units in use, in the order the hardware lists them */
const units = computed(() => {
  const entry = selected.value;
  if (!entry) return [];
  const used = props.devices.map((device) => resolveUnitDevice(entry, device));
  return entry.units
    .map((unit) => unit.device)
    .filter((device) => used.includes(device));
});

/** Repeating a device starts another detector on it. */
const spread = (devices: string[], count: number) =>
  devices.length === 0
    ? []
    : Array.from(
        { length: Math.max(count, devices.length) },
        (_, index) => devices[index % devices.length],
      );

function pickHardware(key: string) {
  const entry = props.hardware?.find((item) => item.key === key);
  if (!entry) return;
  const free =
    entry.units.find((unit) => !props.claimed[unit.device]) ??
    (entry.unlimited ? entry.units[0] : undefined);
  const devices = free ? [free.device] : [];
  emit(
    "change",
    entry.unlimited ? spread(devices, recommended.value) : devices,
  );
}

function toggleUnit(device: string, on: boolean) {
  const entry = selected.value;
  if (!entry) return;
  const next = entry.units
    .map((unit) => unit.device)
    .filter((item) => (item === device ? on : units.value.includes(item)));
  emit("change", entry.unlimited ? spread(next, props.devices.length) : next);
}

const counts = computed(() =>
  Array.from({ length: MAX_DETECTORS }, (_, index) => index + 1)
    .filter((count) => count >= units.value.length)
    .map((count) => ({
      value: String(count),
      label:
        count === recommended.value
          ? `${count} (${t("detectionModels.hardware.countRecommended", {
              count: props.cameraCount,
            })})`
          : String(count),
    })),
);
</script>

<template>
  <p v-if="!hardware">{{ t("detectionModels.hardware.loading") }}</p>
  <template v-else>
    <div class="hardware-picker__field">
      <label :for="`${idPrefix}-hardware`">{{
        t("detectionModels.hardware.label")
      }}</label>
      <ChoiceInput
        :id="`${idPrefix}-hardware`"
        :label="t('detectionModels.hardware.label')"
        :model-value="selected?.key ?? ''"
        :choices="
          hardware.map((entry) => ({
            value: entry.key,
            label:
              entry.count > 1 ? `${entry.name} (${entry.count})` : entry.name,
          }))
        "
        :placeholder="t('detectionModels.hardware.placeholder')"
        :disabled="disabled"
        @update:model-value="pickHardware"
      />
      <p v-if="devices.length > 0 && !selected" class="is-problem">
        {{
          t("detectionModels.hardware.unrecognized", {
            devices: devices.join(", "),
          })
        }}
      </p>
      <p>{{ t("detectionModels.hardware.description") }}</p>
    </div>
    <div
      v-if="selected && (selected.units.length > 1 || !selected.unlimited)"
      class="hardware-picker__units"
    >
      <p>{{ t("detectionModels.hardware.unitsDescription") }}</p>
      <label v-for="unit in selected.units" :key="unit.device">
        <input
          type="checkbox"
          :checked="units.includes(unit.device)"
          :disabled="
            disabled || (!selected.unlimited && !!claimed[unit.device])
          "
          @change="
            toggleUnit(unit.device, ($event.target as HTMLInputElement).checked)
          "
        />
        {{ unit.label }}
        <small v-if="!selected.unlimited && claimed[unit.device]">{{
          t("detectionModels.hardware.claimedBy", {
            scene: claimed[unit.device],
          })
        }}</small>
      </label>
    </div>
    <div v-if="selected?.unlimited" class="hardware-picker__field">
      <label :for="`${idPrefix}-count`">{{
        t("detectionModels.hardware.detectorCount")
      }}</label>
      <ChoiceInput
        :id="`${idPrefix}-count`"
        :label="t('detectionModels.hardware.detectorCount')"
        :model-value="String(devices.length || 1)"
        :choices="counts"
        :disabled="disabled"
        @update:model-value="emit('change', spread(units, Number($event)))"
      />
      <p>{{ t("detectionModels.hardware.detectorCountDescription") }}</p>
    </div>
  </template>
</template>

<style scoped>
.hardware-picker__field,
.hardware-picker__units {
  display: grid;
  gap: 6px;
  max-inline-size: 42rem;

  > label {
    font-size: var(--text-base);
    font-weight: 500;
  }

  .control {
    max-inline-size: 24rem;
  }
}

.hardware-picker__units > label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-block-size: 28px;
  font-size: var(--text-md);
  font-weight: 400;

  input {
    accent-color: var(--accent-strong);
  }

  small {
    color: var(--text-tertiary);
  }
}

p {
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--text-tertiary);

  &.is-problem {
    color: var(--danger);
  }
}
</style>
