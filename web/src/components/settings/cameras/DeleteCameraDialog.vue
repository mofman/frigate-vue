<script setup lang="ts">
/** Removes a camera and everything recorded by it, after two questions. */
import { computed, shallowRef, watch } from "vue";
import { HttpError, http } from "@/api/http";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import { plainText } from "@/settings/plainText";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import ChoiceInput from "../form/widgets/ChoiceInput.vue";

const props = defineProps<{ cameras: { value: string; label: string }[] }>();
const open = defineModel<boolean>("open", { required: true });
const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const TEXT = "cameraManagement.deleteCameraDialog";

const camera = shallowRef("");
const confirming = shallowRef(false);
const deleteExports = shallowRef(false);
const busy = shallowRef(false);
watch(open, () => {
  camera.value = "";
  confirming.value = false;
  deleteExports.value = false;
});
const label = computed(
  () =>
    props.cameras.find((item) => item.value === camera.value)?.label ??
    camera.value,
);

async function remove() {
  busy.value = true;
  try {
    await http.delete(
      `cameras/${camera.value}?delete_exports=${deleteExports.value}`,
    );
    await settings.reloadConfig();
    showToast(t(`${TEXT}.success`, { cameraName: label.value }), "success");
    open.value = false;
  } catch (error) {
    const reason = error instanceof HttpError ? error.detail : undefined;
    showToast(
      reason ?? t(`${TEXT}.error`, { cameraName: label.value }),
      "error",
    );
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="t(`${TEXT}.${confirming ? 'confirmTitle' : 'title'}`)"
    :persistent="busy"
  >
    <template v-if="!confirming">
      <p>{{ t(`${TEXT}.description`) }}</p>
      <ChoiceInput
        v-model="camera"
        :label="t('cameraManagement.selectCamera')"
        :choices="cameras"
        :placeholder="t(`${TEXT}.selectPlaceholder`)"
      />
    </template>
    <template v-else>
      <p>
        {{ plainText(t(`${TEXT}.confirmWarning`, { cameraName: label })) }}
      </p>
      <ToggleSwitch
        v-model="deleteExports"
        :label="t(`${TEXT}.deleteExports`)"
        :disabled="busy"
      />
    </template>
    <template #actions>
      <AppButton
        :disabled="busy"
        @click="confirming ? (confirming = false) : (open = false)"
        >{{
          t(confirming ? "common:button.back" : "common:button.cancel")
        }}</AppButton
      >
      <AppButton
        v-if="!confirming"
        variant="danger"
        :disabled="!camera"
        @click="confirming = true"
        >{{ t("common:button.delete") }}</AppButton
      >
      <AppButton v-else variant="danger" :disabled="busy" @click="remove">{{
        t(`${TEXT}.confirmButton`)
      }}</AppButton>
    </template>
  </AppDialog>
</template>
