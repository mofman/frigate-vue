<script setup lang="ts">
/** Cameras a role may see; with a name field for a new role. */
import { computed, shallowRef, useId, watch } from "vue";
import { useT } from "@/composables/useT";
import { plainText } from "@/settings/plainText";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";

const props = defineProps<{
  /** the role being edited, or none for a new one */
  role?: string;
  selected: string[];
  taken: string[];
  cameras: { name: string; label: string }[];
  saving: boolean;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ save: [role: string, cameras: string[]] }>();
const { t } = useT(["views/settings", "common"]);

const formId = useId();
const name = shallowRef("");
const picked = shallowRef<string[]>([]);
const submitted = shallowRef(false);
watch(open, (value) => {
  if (!value) return;
  name.value = "";
  picked.value = props.selected;
  submitted.value = false;
});

const nameProblem = computed(() => {
  if (props.role) return undefined;
  const text = "roles.dialog.form.role";
  if (!name.value) return t(`${text}.roleIsRequired`);
  if (!/^[A-Za-z0-9._]+$/.test(name.value)) return t(`${text}.roleOnlyInclude`);
  return props.taken.includes(name.value) ? t(`${text}.roleExists`) : undefined;
});

const toggle = (camera: string, on: boolean) => {
  const others = picked.value.filter((item) => item !== camera);
  picked.value = on ? [...others, camera] : others;
};
function submit() {
  submitted.value = true;
  if (nameProblem.value || picked.value.length === 0) return;
  emit("save", props.role ?? name.value, picked.value);
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    :title="
      t(
        role
          ? 'roles.dialog.editCameras.title'
          : 'roles.dialog.createRole.title',
      )
    "
  >
    <form :id="formId" class="role-dialog" @submit.prevent="submit">
      <p>
        {{
          role
            ? plainText(t("roles.dialog.editCameras.desc", { role }))
            : t("roles.dialog.createRole.desc")
        }}
      </p>
      <TextField
        v-if="!role"
        v-model.trim="name"
        :label="t('roles.dialog.form.role.title')"
        :placeholder="t('roles.dialog.form.role.placeholder')"
        :hint="t('roles.dialog.form.role.desc')"
        :error="submitted ? nameProblem : undefined"
      />
      <fieldset>
        <legend>{{ t("roles.dialog.form.cameras.title") }}</legend>
        <p>{{ t("roles.dialog.form.cameras.desc") }}</p>
        <ToggleSwitch
          v-for="camera in cameras"
          :key="camera.name"
          :label="camera.label"
          :model-value="picked.includes(camera.name)"
          @update:model-value="toggle(camera.name, $event)"
        />
        <p v-if="submitted && picked.length === 0" role="alert">
          {{ t("roles.dialog.form.cameras.required") }}
        </p>
      </fieldset>
    </form>
    <template #actions>
      <AppButton @click="open = false">{{
        t("common:button.cancel")
      }}</AppButton>
      <AppButton
        type="submit"
        variant="primary"
        :form="formId"
        :disabled="saving"
        >{{ t("common:button.save") }}</AppButton
      >
    </template>
  </AppDialog>
</template>

<style scoped>
.role-dialog {
  display: grid;
  gap: 16px;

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

  p {
    font-size: var(--text-sm);
    color: var(--text-tertiary);

    &[role="alert"] {
      color: var(--danger);
    }
  }
}
</style>
