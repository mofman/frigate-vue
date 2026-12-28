<script setup lang="ts">
/** Named sets of camera overrides, and which one is active. */
import { computed, shallowRef, useId } from "vue";
import { Pencil, Plus, Trash2 } from "@lucide/vue";
import { errorMessage, http } from "@/api/http";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import { PROFILE_ELIGIBLE_SECTIONS } from "@/settings/configDiff";
import { labelName } from "@/settings/fieldText";
import { profileColor } from "@/settings/profileColor";
import { processCameraName } from "@/utils/cameraWizard";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import IconButton from "@/components/ui/IconButton.vue";
import TextField from "@/components/ui/TextField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import ChoiceInput from "../form/widgets/ChoiceInput.vue";
import PagePanel from "../PagePanel.vue";
import SettingRow from "../SettingRow.vue";

const { t } = useT(["views/settings", "common", "config/cameras"]);
const settings = useSettings();
const formId = useId();

const enabled = computed(
  () => settings.profileNames.length > 0 || settings.profilesEnabled,
);
const NONE = "none";

/** What each profile changes, camera by camera. */
const profiles = computed(() =>
  settings.profileNames.map((name) => ({
    name,
    label: settings.profileLabel(name),
    cameras: Object.values(settings.config?.cameras ?? {}).flatMap((camera) => {
      const stored = camera.profiles?.[name] as
        Record<string, unknown> | undefined;
      const sections = [...PROFILE_ELIGIBLE_SECTIONS, "enabled"].filter(
        (section) => stored?.[section] != null,
      );
      return sections.length === 0
        ? []
        : [
            {
              name: camera.name,
              label: camera.friendly_name || camera.name.replaceAll("_", " "),
              sections: sections.map((section) =>
                section === "enabled"
                  ? t("config/cameras:enabled.label")
                  : t(`config/cameras:${section}.label`, {
                      defaultValue: labelName(section),
                    }),
              ),
            },
          ];
    }),
  })),
);

// --- active profile --------------------------------------------------------
const busy = shallowRef(false);
const activate = (value: string) => http.put("camera/*/set/profile", { value });
async function setActive(value: string) {
  busy.value = true;
  try {
    await activate(value);
    showToast(
      value === NONE
        ? t("profiles.deactivated")
        : t("profiles.activated", { profile: settings.profileLabel(value) }),
      "success",
    );
  } catch (error) {
    showToast(
      `${t("profiles.activateFailed")}: ${errorMessage(error)}`,
      "error",
    );
  } finally {
    await settings.refreshProfiles();
    busy.value = false;
  }
}

// --- add and rename --------------------------------------------------------
const editing = shallowRef<"add" | "rename">();
const target = shallowRef("");
const friendlyName = shallowRef("");
const typedId = shallowRef<string>();
const submitted = shallowRef(false);
const id = computed({
  // follows the name until it is changed by hand
  get: () =>
    typedId.value ??
    (friendlyName.value.trim()
      ? processCameraName(friendlyName.value).name
      : ""),
  set: (value) => (typedId.value = value),
});
const nameProblem = computed(() =>
  friendlyName.value.trim().length < 2
    ? t("profiles.error.mustBeAtLeastTwoCharacters")
    : undefined,
);
const idProblem = computed(() => {
  if (editing.value === "rename") return undefined;
  const value = id.value.trim();
  if (value.length < 2) return t("profiles.error.mustBeAtLeastTwoCharacters");
  if (value.includes(".")) return t("profiles.error.mustNotContainPeriod");
  return settings.profileNames.includes(value)
    ? t("profiles.error.alreadyExists")
    : undefined;
});
function edit(kind: "add" | "rename", name = "") {
  editing.value = kind;
  target.value = name;
  friendlyName.value = name && settings.profileLabel(name);
  typedId.value = undefined;
  submitted.value = false;
}
async function save() {
  submitted.value = true;
  if (nameProblem.value || idProblem.value) return;
  const isNew = editing.value === "add";
  const profile = friendlyName.value.trim();
  const done = await settings.apply(
    {
      requires_restart: 0,
      config_data: {
        profiles: {
          [isNew ? id.value.trim() : target.value]: { friendly_name: profile },
        },
      },
    },
    t(isNew ? "profiles.createSuccess" : "profiles.renameSuccess", {
      profile,
    }),
  );
  await settings.refreshProfiles();
  if (done) editing.value = undefined;
}

// --- delete ----------------------------------------------------------------
const deleting = shallowRef(false);
async function remove() {
  const name = target.value;
  busy.value = true;
  try {
    if (settings.activeProfile === name) await activate(NONE);
    const cameras = Object.values(settings.config?.cameras ?? {})
      .filter((camera) => camera.profiles?.[name])
      .map((camera) => [camera.name, { profiles: { [name]: "" } }]);
    await settings.apply(
      {
        requires_restart: 0,
        config_data: {
          profiles: { [name]: "" },
          ...(cameras.length > 0
            ? { cameras: Object.fromEntries(cameras) }
            : {}),
        },
      },
      t("profiles.deleteSuccess", { profile: settings.profileLabel(name) }),
    );
  } catch (error) {
    settings.toastError(error);
  } finally {
    await settings.refreshProfiles();
    busy.value = false;
    deleting.value = false;
  }
}
</script>

<template>
  <PagePanel
    :title="t('profiles.title')"
    :description="
      t(
        enabled
          ? 'profiles.enabledDescription'
          : 'profiles.disabledDescription',
      )
    "
    docs="/configuration/profiles"
  >
    <template v-if="enabled" #actions>
      <AppButton variant="primary" @click="edit('add')">
        <template #icon><Plus /></template>
        {{ t("profiles.addProfile") }}
      </AppButton>
    </template>
    <ToggleSwitch
      v-if="settings.profileNames.length === 0"
      v-model="settings.profilesEnabled"
      class="profiles-page__enable"
      :label="t('profiles.enableSwitch')"
    />
    <template v-if="enabled">
      <EmptyState
        v-if="profiles.length === 0"
        :title="t('profiles.noProfiles')"
      />
      <SettingRow
        v-else
        for="active-profile"
        :label="t('profiles.activeProfile')"
      >
        <ChoiceInput
          id="active-profile"
          :label="t('profiles.activeProfile')"
          :model-value="settings.activeProfile ?? NONE"
          :choices="[
            { value: NONE, label: t('profiles.noActiveProfile') },
            ...profiles.map(({ name, label }) => ({ value: name, label })),
          ]"
          :disabled="busy"
          @update:model-value="setActive"
        />
      </SettingRow>
      <section
        v-for="profile in profiles"
        :key="profile.name"
        class="profiles-page__profile"
        :style="{
          '--profile': profileColor(profile.name, settings.profileNames),
        }"
      >
        <header>
          <h3>
            {{ profile.label }}
            <small v-if="settings.activeProfile === profile.name">{{
              t("profiles.active")
            }}</small>
          </h3>
          <IconButton
            :label="t('profiles.renameProfile')"
            @click="edit('rename', profile.name)"
            ><Pencil
          /></IconButton>
          <IconButton
            :label="t('profiles.deleteProfile')"
            @click="((target = profile.name), (deleting = true))"
            ><Trash2
          /></IconButton>
        </header>
        <p v-if="profile.cameras.length === 0">
          {{ t("profiles.noOverrides") }}
        </p>
        <dl v-else>
          <template v-for="camera in profile.cameras" :key="camera.name">
            <dt>{{ camera.label }}</dt>
            <dd>{{ camera.sections.join(", ") }}</dd>
          </template>
        </dl>
      </section>
    </template>

    <AppDialog
      :open="!!editing"
      :title="
        t(
          editing === 'rename'
            ? 'profiles.renameProfile'
            : 'profiles.newProfile',
        )
      "
      @update:open="editing = undefined"
    >
      <form :id="formId" class="profiles-page__form" @submit.prevent="save">
        <TextField
          v-model="friendlyName"
          :label="t('profiles.friendlyNameLabel')"
          :placeholder="t('profiles.profileNamePlaceholder')"
          :error="submitted ? nameProblem : undefined"
        />
        <TextField
          v-if="editing !== 'rename'"
          v-model="id"
          :label="t('profiles.profileIdLabel')"
          :hint="t('profiles.profileIdDescription')"
          :error="submitted ? idProblem : undefined"
        />
      </form>
      <template #actions>
        <AppButton @click="editing = undefined">{{
          t("common:button.cancel")
        }}</AppButton>
        <AppButton
          type="submit"
          variant="primary"
          :form="formId"
          :disabled="settings.saving"
          >{{
            t(editing === "rename" ? "common:button.save" : "common:button.add")
          }}</AppButton
        >
      </template>
    </AppDialog>
    <ConfirmDialog
      v-model:open="deleting"
      :title="t('profiles.deleteProfile')"
      :text="
        t('profiles.deleteProfileConfirm', {
          profile: settings.profileLabel(target),
        })
      "
      :confirm-label="t('common:button.delete')"
      :busy="busy"
      @confirm="remove"
    />
  </PagePanel>
</template>

<style scoped>
.profiles-page__enable {
  max-inline-size: 24rem;
  margin-inline: -10px;
}

.profiles-page__profile {
  display: grid;
  gap: 10px;
  padding: 12px 16px;
  border: 1px solid var(--glass-border);
  border-inline-start: 3px solid var(--profile);
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);

  header {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  h3 {
    flex: 1;
    font-size: var(--text-base);
    font-weight: 600;
  }

  small {
    margin-inline-start: 8px;
    font-weight: 500;
    color: var(--success);
  }

  p,
  dt {
    font-size: var(--text-md);
    color: var(--text-tertiary);
  }

  dl {
    display: grid;
    grid-template-columns: minmax(6rem, auto) 1fr;
    gap: 6px 20px;
    font-size: var(--text-md);
  }

  dt {
    text-transform: capitalize;
  }
}

.profiles-page__form {
  display: grid;
  gap: 16px;
}
</style>
