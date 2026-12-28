<script setup lang="ts">
/** Copies chosen settings of a camera to other cameras or to a new one. */
import { computed, shallowRef, watch } from "vue";
import { errorMessage, http } from "@/api/http";
import { useQuery } from "@/api/query";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import {
  buildClonedCameraPayloads,
  buildClonePreviewItems,
  CLONE_CATEGORIES,
  getCategoryDefaults,
  resolutionsMatch,
  type CloneCategoryKey,
  type RawCameraPaths,
} from "@/settings/cameraClone";
import { saveRequest } from "@/settings/sectionForm";
import { processCameraName } from "@/utils/cameraWizard";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import ChangesPreview from "../ChangesPreview.vue";
import ChoiceInput from "../form/widgets/ChoiceInput.vue";
import MessageBox from "../form/MessageBox.vue";

const props = defineProps<{ cameras: { value: string; label: string }[] }>();
const open = defineModel<boolean>("open", { required: true });
const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const TEXT = "cameraManagement.clone";

const { data: rawPaths } = useQuery<RawCameraPaths>(
  () => (open.value ? "config/raw_paths" : null),
  { revalidateOnFocus: false },
);

const source = shallowRef("");
const toNew = shallowRef(true);
const newName = shallowRef("");
const targets = shallowRef<string[]>([]);
const keys = shallowRef(new Set<CloneCategoryKey>());
const busy = shallowRef(false);
watch(open, (value) => {
  if (!value) return;
  source.value = "";
  toNew.value = true;
  newName.value = "";
  targets.value = [];
  keys.value = getCategoryDefaults(true);
});
watch(toNew, (value) => (keys.value = getCategoryDefaults(value)));
watch(source, (name) => {
  targets.value = targets.value.filter((target) => target !== name);
});

const labelOf = (name: string) =>
  props.cameras.find((item) => item.value === name)?.label ?? name;
const others = computed(() =>
  props.cameras.filter((item) => item.value !== source.value),
);
const sourceConfig = computed(() => settings.config?.cameras[source.value]);

const nameProblem = computed(() => {
  const typed = newName.value.trim();
  if (!toNew.value || !typed) return undefined;
  const { name } = processCameraName(typed);
  if (!name) return t(`${TEXT}.target.newNameInvalid`);
  const { cameras = {}, go2rtc } = settings.config ?? {};
  return name in cameras || name in (go2rtc?.streams ?? {})
    ? t(`${TEXT}.target.newNameCollision`)
    : undefined;
});

// zones and masks follow the detect resolution
const mismatched = computed(() =>
  toNew.value
    ? []
    : targets.value.filter(
        (name) =>
          !resolutionsMatch(
            sourceConfig.value?.detect,
            settings.config?.cameras[name]?.detect,
          ),
      ),
);

const groups = computed(() =>
  (["general", "spatial", "streams"] as const)
    .map((group) => ({
      group,
      items: CLONE_CATEGORIES.filter(
        (item) => item.group === group && (toNew.value || !item.newCameraOnly),
      ),
    }))
    .filter(({ items }) => items.length > 0),
);
function toggle(key: CloneCategoryKey) {
  const next = new Set(keys.value);
  if (!next.delete(key)) next.add(key);
  keys.value = next;
}
/** Streams are always copied to a new camera, so they are left alone. */
function selectAll(on: boolean) {
  const next = new Set(keys.value);
  for (const item of groups.value.flatMap(({ items }) => items)) {
    if (item.group === "streams") continue;
    if (!on) next.delete(item.key);
    else if (item.group !== "spatial" || mismatched.value.length === 0) {
      next.add(item.key);
    }
  }
  keys.value = next;
}

const plans = computed(() => {
  const { config, schema } = settings;
  const from = sourceConfig.value;
  if (!config || !schema || !from) return [];
  const names = toNew.value
    ? newName.value.trim() && !nameProblem.value
      ? [newName.value.trim()]
      : []
    : targets.value;
  return names.map((name) => ({
    target: toNew.value ? processCameraName(name).name : name,
    label: toNew.value ? name : labelOf(name),
    payloads: buildClonedCameraPayloads({
      sourceCfg: from,
      sourceName: source.value,
      targetInput: name,
      targetIsNew: toNew.value,
      selectedKeys: keys.value,
      fullConfig: config,
      fullSchema: schema,
      rawPaths: rawPaths.value,
    }),
  }));
});
const changes = computed(() =>
  plans.value.flatMap((plan) =>
    buildClonePreviewItems(plan.payloads, plan.target),
  ),
);
const needsRestart = computed(() =>
  plans.value.some((plan) =>
    plan.payloads.some((payload) => payload.needsRestart),
  ),
);
// without the real urls a new camera would be saved with masked credentials
const ready = computed(
  () => changes.value.length > 0 && (!toNew.value || !!rawPaths.value),
);

async function clone() {
  busy.value = true;
  const done: string[] = [];
  const failed: string[] = [];
  let reason = "";
  for (const { label, payloads } of plans.value) {
    try {
      // in order: later sections refer to zones of earlier ones
      for (const payload of payloads) {
        await http.put("config/set", saveRequest(payload));
      }
      done.push(label);
    } catch (error) {
      failed.push(label);
      reason = errorMessage(error);
    }
  }
  const restart = needsRestart.value;
  await settings.reloadConfig().catch(() => undefined);
  busy.value = false;

  if (failed.length > 0) {
    showToast(
      toNew.value
        ? t(`${TEXT}.toast.submitError`, { errorMessage: reason })
        : t(`${TEXT}.toast.partialFailureMulti`, {
            successCount: done.length,
            failed: failed.join(", "),
            errorMessage: reason,
          }),
      "error",
      10_000,
    );
    return;
  }
  const suffix = restart ? "WithRestart" : "";
  const message =
    done.length === 1
      ? t(`${TEXT}.toast.success${suffix}`, { cameraName: done[0] })
      : t(`${TEXT}.toast.successMulti${suffix}`, { count: done.length });
  if (restart) settings.toastRestart(message);
  else showToast(message, "success");
  open.value = false;
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    persistent
    width="46rem"
    :title="t(`${TEXT}.title`)"
  >
    <div class="clone-camera">
      <p>{{ t(`${TEXT}.description`) }}</p>
      <label class="clone-camera__source">
        <span>{{ t(`${TEXT}.source.label`) }}</span>
        <ChoiceInput
          v-model="source"
          :label="t(`${TEXT}.source.label`)"
          :choices="cameras"
          :placeholder="t(`${TEXT}.source.placeholder`)"
        />
      </label>
      <fieldset>
        <legend>{{ t(`${TEXT}.target.legend`) }}</legend>
        <label>
          <input v-model="toNew" type="radio" :value="true" />
          {{ t(`${TEXT}.target.newRadio`) }}
        </label>
        <label>
          <input
            v-model="toNew"
            type="radio"
            :value="false"
            :disabled="others.length === 0"
          />
          {{ t(`${TEXT}.target.existingCamerasRadio`) }}
        </label>
        <TextField
          v-if="toNew"
          v-model="newName"
          :label="t(`${TEXT}.target.newNameLabel`)"
          :placeholder="t(`${TEXT}.target.newNamePlaceholder`)"
          :hint="t(`${TEXT}.target.newStreamsForced`)"
          :error="nameProblem"
        />
        <div v-else class="clone-camera__checks">
          <label v-for="camera in others" :key="camera.value">
            <input v-model="targets" type="checkbox" :value="camera.value" />
            {{ camera.label }}
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{{ t(`${TEXT}.categories.legend`) }}</legend>
        <p>{{ t(`${TEXT}.categories.description`) }}</p>
        <div class="clone-camera__actions">
          <AppButton size="sm" @click="selectAll(true)">{{
            t(`${TEXT}.categories.selectAll`)
          }}</AppButton>
          <AppButton size="sm" @click="selectAll(false)">{{
            t(`${TEXT}.categories.selectNone`)
          }}</AppButton>
        </div>
        <MessageBox v-if="mismatched.length > 0" severity="warning">
          {{
            t(`${TEXT}.categories.spatialWarning`, {
              srcCamera: labelOf(source),
              srcWidth: sourceConfig?.detect.width,
              srcHeight: sourceConfig?.detect.height,
              cameras: mismatched.map(labelOf).join(", "),
            })
          }}
        </MessageBox>
        <template v-for="{ group, items } in groups" :key="group">
          <h4>{{ t(`${TEXT}.categories.${group}`) }}</h4>
          <div class="clone-camera__checks">
            <label v-for="item in items" :key="item.key">
              <input
                type="checkbox"
                :checked="keys.has(item.key)"
                :disabled="item.forcedForNewCamera && toNew"
                @change="toggle(item.key)"
              />
              {{ t(`${TEXT}.categories.items.${item.key}`) }}
            </label>
          </div>
        </template>
      </fieldset>
    </div>
    <template #actions>
      <span class="clone-camera__count">
        {{ t(`${TEXT}.footer.changeCount`, { count: changes.length }) }}
        <ChangesPreview v-if="changes.length > 0" :changes="changes" />
      </span>
      <AppButton :disabled="busy" @click="open = false">{{
        t("common:button.cancel")
      }}</AppButton>
      <AppButton variant="primary" :disabled="busy || !ready" @click="clone">{{
        t(`${TEXT}.footer.${busy ? "submitting" : "submit"}`)
      }}</AppButton>
    </template>
  </AppDialog>
</template>

<style scoped>
.clone-camera {
  display: grid;
  gap: 20px;

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }

  fieldset {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend,
  .clone-camera__source span {
    padding: 0;
    font-size: var(--text-base);
    font-weight: 500;
  }

  h4 {
    margin-block-start: 6px;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-secondary);
  }

  fieldset label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 30px;
    font-size: var(--text-md);
  }

  input:is([type="radio"], [type="checkbox"]) {
    accent-color: var(--accent-strong);
  }
}

.clone-camera__source {
  display: grid;
  gap: 6px;
}

.clone-camera__checks {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 0 12px;
}

.clone-camera__actions {
  display: flex;
  gap: 8px;
}

.clone-camera__count {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-inline-end: auto;
  font-size: var(--text-sm);
  color: var(--text-secondary);
}
</style>
