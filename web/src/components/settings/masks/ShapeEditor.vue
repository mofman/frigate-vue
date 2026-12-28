<script setup lang="ts">
/** Settings of the zone or mask whose outline is being edited. */
import { computed, shallowRef, useId, watch } from "vue";
import { Eraser, Magnet, Undo2 } from "@lucide/vue";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import type { CameraConfig } from "@/settings/configTypes";
import { labelName } from "@/settings/fieldText";
import { plainText } from "@/settings/plainText";
import {
  isSameShape,
  removeLastAdded,
  saveMaskRequest,
  saveZoneRequest,
  shapeArea,
  type Point,
  type Shape,
  type ShapeRequest,
} from "@/settings/shapes";
import { idFromName } from "@/utils/cameraWizard";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import SelectField from "@/components/ui/SelectField.vue";
import TextField from "@/components/ui/TextField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import DocsLink from "../DocsLink.vue";
import MessageBox from "../form/MessageBox.vue";

const props = defineProps<{
  camera: CameraConfig;
  shape: Shape;
  shapes: Shape[];
  profile?: string;
}>();
const points = defineModel<Point[]>("points", { required: true });
const closed = defineModel<boolean>("closed", { required: true });
const snap = defineModel<boolean>("snap", { required: true });
const activeSide = defineModel<number>("activeSide");
const estimatesSpeed = defineModel<boolean>("showSides", { required: true });
const emit = defineEmits<{
  save: [
    request: ShapeRequest,
    done: { message: string; renamed: boolean; enabled: boolean },
  ];
  cancel: [];
}>();

const { t } = useT(["views/settings", "common", "objects"]);
const settings = useSettings();
const formId = useId();
const FORM = "masksAndZones.form";
const text = {
  zone: "masksAndZones.zones",
  motion_mask: "masksAndZones.motionMasks",
  object_mask: "masksAndZones.objectMasks",
}[props.shape.type];
const isZone = props.shape.type === "zone";
const isNew = props.shape.name === "";
const others = props.shapes.filter((shape) => !isSameShape(shape, props.shape));

// --- fields, set once: the editor is made anew for every shape -------------
function freeNumber() {
  let number =
    1 + others.filter(({ type }) => type === props.shape.type).length;
  const taken = new Set(others.map((shape) => shape.name));
  while (taken.has(`${props.shape.type}_${number}`)) number++;
  return number;
}
const number = freeNumber();
const stored = props.shape.zone;
const name = shallowRef(
  props.shape.friendlyName ??
    (isNew && !isZone
      ? t(
          props.shape.type === "motion_mask"
            ? "masksAndZones.motionMasks.defaultName"
            : "masksAndZones.objectMaskLabel",
          { number },
        )
      : props.shape.name),
);
const typedId = shallowRef(
  isNew
    ? isZone
      ? undefined
      : `${props.shape.type}_${number}`
    : props.shape.name,
);
const id = computed({
  get: () =>
    typedId.value ?? (name.value.trim() ? idFromName(name.value, "zone") : ""),
  set: (value) => (typedId.value = value),
});
// a new shape's id follows the name until it is typed over
const idTouched = shallowRef(!isNew);
watch(name, () => {
  if (!idTouched.value)
    typedId.value = idFromName(name.value, props.shape.type);
});

const enabled = shallowRef(props.shape.enabled);
const objects = shallowRef(props.shape.objects);
const maskObject = shallowRef(props.shape.objects[0] ?? "");
const inertia = shallowRef(String(stored?.inertia ?? 3));
const loitering = shallowRef(String(stored?.loitering_time ?? 0));
const distances = shallowRef(
  [0, 1, 2, 3].map((side) => {
    const value = Number.parseFloat(String(stored?.distances?.[side] ?? ""));
    return value > 0 ? String(value) : "";
  }),
);
const threshold = shallowRef(String(stored?.speed_threshold ?? ""));
estimatesSpeed.value = distances.value.some(Boolean);

// --- speed needs four sides ------------------------------------------------
const SIDES = 4;
watch([estimatesSpeed, points], () => {
  if (!estimatesSpeed.value || points.value.length === SIDES) return;
  estimatesSpeed.value = false;
  showToast(t(`${text}.speedThreshold.toast.error.pointLengthError`), "error");
});
const units = computed(() => {
  const imperial = settings.config?.ui.unit_system === "imperial";
  return {
    length: t(`common:unit.length.${imperial ? "feet" : "meters"}`),
    speed: t(`common:unit.speed.${imperial ? "mph" : "kph"}`),
  };
});
const setDistance = (side: number, value: string) => {
  distances.value = distances.value.with(side, value);
};

// --- checks ----------------------------------------------------------------
const NAMES = `${FORM}.zoneName.error`;
function zoneNameProblem(value: string): string | undefined {
  if (value.length < 2) return t(`${NAMES}.mustBeAtLeastTwoCharacters`);
  if (settings.config?.cameras[value]) {
    return t(`${NAMES}.mustNotBeSameWithCamera`);
  }
  return others.some((shape) => shape.name === value)
    ? t(`${NAMES}.alreadyExists`)
    : undefined;
}
const zoneId = computed(() => id.value.trim().replace(/\s+/g, "_"));
const below = (value: string, minimum: number) =>
  value.trim() !== "" && !(Number(value) >= minimum);

const problems = computed(() => {
  if (!isZone) {
    const value = id.value.trim();
    const taken = others.some(
      (shape) => shape.type === props.shape.type && shape.name === value,
    );
    return {
      name: name.value.trim()
        ? undefined
        : t(`${FORM}.name.error.mustNotBeEmpty`),
      id: !value
        ? t(`${FORM}.id.error.mustNotBeEmpty`)
        : taken
          ? t(`${FORM}.id.error.alreadyExists`)
          : undefined,
    };
  }
  const speed = estimatesSpeed.value;
  return {
    name: zoneNameProblem(name.value.trim()),
    id:
      zoneNameProblem(zoneId.value) ??
      (zoneId.value.includes(".")
        ? t(`${NAMES}.mustNotContainPeriod`)
        : undefined),
    inertia: below(inertia.value, 1)
      ? t(`${FORM}.inertia.error.mustBeAboveZero`)
      : undefined,
    loitering: below(loitering.value, 0)
      ? t(`${FORM}.loiteringTime.error.mustBeGreaterOrEqualZero`)
      : speed && Number(loitering.value) > 0
        ? t(`${text}.speedThreshold.toast.error.loiteringTimeError`)
        : undefined,
    distances: !speed
      ? undefined
      : distances.value.some((value) => !value.trim())
        ? t(`${FORM}.distance.error.mustBeFilled`)
        : distances.value.some((value) => below(value, 0.1))
          ? t(`${FORM}.distance.error.text`)
          : undefined,
    threshold:
      speed && below(threshold.value, 0.1)
        ? t(`${FORM}.speed.error.mustBeGreaterOrEqualTo`)
        : undefined,
  };
});
const isValid = computed(
  () => closed.value && Object.values(problems.value).every((item) => !item),
);
// nothing is wrong yet with a zone that has no name because it is new
const showNames = shallowRef(!isNew);
watch([name, typedId], () => (showNames.value = true));

const LARGE_AREA = 0.35;
const area = computed(() =>
  props.shape.type === "motion_mask" && closed.value
    ? shapeArea(points.value)
    : 0,
);

// --- objects ---------------------------------------------------------------
const labels = computed(() => {
  const tracked = Object.values(settings.config?.cameras ?? {}).flatMap(
    (camera) => camera.objects.track,
  );
  return [...new Set([...tracked, ...props.shape.objects])]
    .map((value) => ({ value, label: labelName(value) }))
    .sort((a, b) => a.label.localeCompare(b.label));
});
const toggleObject = (label: string, on: boolean) => {
  const rest = objects.value.filter((item) => item !== label);
  objects.value = on ? [...rest, label] : rest;
};

const optionalNumber = (value: string) =>
  value.trim() === "" ? undefined : Number(value);
function submit() {
  if (!isValid.value) return;
  const common = {
    friendlyName: name.value.trim(),
    enabled: enabled.value,
    points: points.value,
  };
  const newId = isZone ? zoneId.value : id.value.trim();
  const request = isZone
    ? saveZoneRequest(
        props.camera,
        props.shape,
        {
          ...common,
          name: newId,
          objects: objects.value,
          inertia: optionalNumber(inertia.value),
          loiteringTime: optionalNumber(loitering.value),
          distances: estimatesSpeed.value
            ? distances.value.map(Number)
            : undefined,
          speedThreshold: optionalNumber(threshold.value),
        },
        props.profile,
      )
    : saveMaskRequest(
        props.camera,
        isNew && maskObject.value
          ? { ...props.shape, objects: [maskObject.value] }
          : props.shape,
        { ...common, name: newId },
        props.profile,
      );
  const shown = common.friendlyName || newId;
  emit("save", request, {
    message: isZone
      ? t(`${text}.toast.success`, { zoneName: shown })
      : t(`${text}.toast.success.title`, { polygonName: shown }),
    renamed: newId !== props.shape.name,
    enabled: enabled.value,
  });
}
</script>

<template>
  <form :id="formId" class="shape-editor" @submit.prevent="submit">
    <h3>{{ t(`${text}.${isNew ? "add" : "edit"}`) }}</h3>
    <p>{{ t(`${text}.desc.title`) }}</p>
    <div class="shape-editor__tools">
      <span>{{ t(`${text}.point`, { count: points.length }) }}</span>
      <IconButton
        size="sm"
        :label="t(`${FORM}.polygonDrawing.removeLastPoint`)"
        :disabled="points.length === 0"
        @click="
          ((points = removeLastAdded(points)),
          (closed = closed && points.length >= 3))
        "
        ><Undo2
      /></IconButton>
      <IconButton
        size="sm"
        :label="t(`${FORM}.polygonDrawing.reset.label`)"
        :disabled="points.length === 0"
        @click="((points = []), (closed = false))"
        ><Eraser
      /></IconButton>
      <IconButton
        size="sm"
        :active="snap"
        :label="t(`${FORM}.polygonDrawing.snapPoints.${!snap}`)"
        @click="snap = !snap"
        ><Magnet
      /></IconButton>
    </div>
    <p v-if="!closed">{{ t(`${text}.clickDrawPolygon`) }}</p>
    <MessageBox v-if="area >= LARGE_AREA" severity="warning">
      {{
        t(`${text}.polygonAreaTooLarge.title`, {
          polygonArea: Math.round(area * 100),
        })
      }}
      {{ t(`${text}.polygonAreaTooLarge.tips`) }}
    </MessageBox>

    <TextField
      v-model="name"
      :label="t(`${text}.name.title`)"
      :placeholder="
        t(`${text}.name.${isZone ? 'inputPlaceHolder' : 'placeholder'}`)
      "
      :hint="t(`${text}.name.${isZone ? 'tips' : 'description'}`)"
      :error="showNames ? problems.name : undefined"
    />
    <TextField
      v-model="id"
      :label="t('common:label.ID')"
      :disabled="!isNew && !!profile"
      :error="showNames ? problems.id : undefined"
      @input="idTouched = true"
    />
    <div>
      <ToggleSwitch
        v-model="enabled"
        :label="
          t(
            isZone
              ? 'masksAndZones.zones.enabled.title'
              : 'masksAndZones.masks.enabled.title',
          )
        "
      />
      <p>
        {{
          t(
            isZone
              ? "masksAndZones.zones.enabled.description"
              : "masksAndZones.masks.enabled.description",
          )
        }}
      </p>
    </div>

    <SelectField
      v-if="shape.type === 'object_mask'"
      v-model="maskObject"
      :label="t(`${text}.objects.title`)"
      :hint="t(`${text}.objects.desc`)"
      :disabled="!isNew"
      :options="[
        { value: '', label: t(`${text}.objects.allObjectTypes`) },
        ...labels,
      ]"
    />
    <template v-if="isZone">
      <TextField
        v-model="inertia"
        inputmode="numeric"
        placeholder="3"
        :label="t(`${text}.inertia.title`)"
        :hint="plainText(t(`${text}.inertia.desc`))"
        :error="problems.inertia"
      />
      <TextField
        v-model="loitering"
        inputmode="numeric"
        placeholder="0"
        :label="t(`${text}.loiteringTime.title`)"
        :hint="plainText(t(`${text}.loiteringTime.desc`))"
        :error="problems.loitering"
      />
      <fieldset>
        <legend>{{ t(`${text}.objects.title`) }}</legend>
        <p>{{ t(`${text}.objects.desc`) }}</p>
        <div class="shape-editor__objects">
          <ToggleSwitch
            :label="t(`${text}.allObjects`)"
            :model-value="objects.length === 0"
            :disabled="objects.length === 0"
            @update:model-value="objects = []"
          />
          <ToggleSwitch
            v-for="option in labels"
            :key="option.value"
            :label="option.label"
            :model-value="objects.includes(option.value)"
            @update:model-value="toggleObject(option.value, $event)"
          />
        </div>
      </fieldset>
      <div>
        <ToggleSwitch
          v-model="estimatesSpeed"
          :label="t(`${text}.speedEstimation.title`)"
        />
        <p>{{ t(`${text}.speedEstimation.desc`) }}</p>
        <DocsLink path="/configuration/zones#speed-estimation" />
      </div>
      <template v-if="estimatesSpeed">
        <div class="shape-editor__sides">
          <TextField
            v-for="(side, index) in ['A', 'B', 'C', 'D']"
            :key="side"
            inputmode="decimal"
            :label="
              t(`${text}.speedEstimation.line${side}Distance`, {
                unit: units.length,
              })
            "
            :model-value="distances[index]"
            @update:model-value="setDistance(index, $event)"
            @focus="activeSide = index"
            @blur="activeSide = undefined"
          />
        </div>
        <p v-if="problems.distances" role="alert">{{ problems.distances }}</p>
        <TextField
          v-model="threshold"
          inputmode="decimal"
          :label="t(`${text}.speedThreshold.title`, { unit: units.speed })"
          :hint="t(`${text}.speedThreshold.desc`)"
          :error="problems.threshold"
        />
      </template>
    </template>

    <p v-if="!closed && points.length > 0" role="alert">
      {{ t(`${FORM}.polygonDrawing.error.mustBeFinished`) }}
    </p>
    <div class="shape-editor__actions">
      <AppButton @click="emit('cancel')">{{
        t("common:button.cancel")
      }}</AppButton>
      <AppButton
        type="submit"
        variant="primary"
        :disabled="!isValid || settings.saving"
        >{{ t("common:button.save") }}</AppButton
      >
    </div>
  </form>
</template>

<style scoped>
.shape-editor {
  display: grid;
  gap: 16px;

  h3 {
    font-size: var(--text-base);
    font-weight: 600;
  }

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);

    &[role="alert"] {
      color: var(--danger);
    }
  }

  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    font-size: var(--text-md);
    font-weight: 500;
  }
}

.shape-editor__tools {
  display: flex;
  align-items: center;
  gap: 4px;

  span {
    margin-inline-end: auto;
    font-size: var(--text-md);
    color: var(--text-secondary);
  }
}

.shape-editor__objects {
  overflow-y: auto;
  max-block-size: 260px;
  margin-block-start: 8px;
  padding: 4px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);
}

.shape-editor__sides {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.shape-editor__actions {
  position: sticky;
  inset-block-end: 0;
  display: flex;
  justify-content: end;
  gap: 8px;
  padding-block: 12px;
  background: var(--bg-base);
}
</style>
