<script setup lang="ts">
/** Viewer roles limited to some of the cameras. */
import { computed, shallowRef } from "vue";
import { Pencil, Plus, Trash2 } from "@lucide/vue";
import { errorMessage, http } from "@/api/http";
import { useQuery } from "@/api/query";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import { isReplayCamera } from "@/settings/constants";
import { plainText } from "@/settings/plainText";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import DataTable from "../DataTable.vue";
import PagePanel from "../PagePanel.vue";
import RoleDialog from "../users/RoleDialog.vue";

const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const { data: users, refresh } =
  useQuery<{ username: string; role?: string }[]>("users");

const BUILT_IN = ["admin", "viewer"];
const roles = computed(() =>
  Object.entries(settings.config?.auth?.roles ?? {})
    .filter(([name]) => name !== "admin")
    .map(([name, cameras]) => ({
      name,
      cameras: Array.isArray(cameras) ? (cameras as string[]) : [],
    })),
);
const cameras = computed(() =>
  Object.values(settings.config?.cameras ?? {})
    .filter((camera) => !isReplayCamera(camera.name))
    .sort((a, b) => a.ui.order - b.ui.order)
    .map((camera) => ({
      name: camera.name,
      label: camera.friendly_name || camera.name.replaceAll("_", " "),
    })),
);
function describe(names: string[]): string {
  if (names.length === 0) return t("common:menu.live.allCameras");
  if (names.length > 5) {
    return t("roles.table.cameraCount", { count: names.length });
  }
  return names
    .map((name) => cameras.value.find((item) => item.name === name)?.label)
    .map((label, index) => label ?? names[index])
    .join(", ");
}

const editing = shallowRef(false);
const deleting = shallowRef(false);
const role = shallowRef<string>();
const busy = shallowRef(false);
const selected = computed(
  () => roles.value.find((item) => item.name === role.value)?.cameras ?? [],
);

const write = (name: string, value: string[] | "", message: string) =>
  settings.apply(
    {
      requires_restart: 0,
      update_topic: "config/auth",
      config_data: { auth: { roles: { [name]: value } } },
    },
    message,
  );

function edit(name?: string) {
  role.value = name;
  editing.value = true;
}
async function save(name: string, names: string[]) {
  const done = await write(
    name,
    names,
    t(`roles.toast.success.${role.value ? "updateCameras" : "createRole"}`, {
      role: name,
    }),
  );
  if (done) editing.value = false;
}

/** Move the users first, so nobody is left with a role that is gone. */
async function remove() {
  const name = role.value;
  if (!name) return;
  busy.value = true;
  try {
    const affected = (users.value ?? []).filter((user) => user.role === name);
    await Promise.all(
      affected.map((user) =>
        http.put(`users/${encodeURIComponent(user.username)}/role`, {
          role: "viewer",
        }),
      ),
    );
    if (affected.length > 0) {
      showToast(
        t("roles.toast.success.userRolesUpdated", { count: affected.length }),
        "success",
      );
    }
    await write(name, "", t("roles.toast.success.deleteRole", { role: name }));
  } catch (error) {
    showToast(
      t("roles.toast.error.userUpdateFailed", {
        errorMessage: errorMessage(error),
      }),
      "error",
    );
  } finally {
    await refresh();
    busy.value = false;
    deleting.value = false;
  }
}
</script>

<template>
  <PagePanel
    :title="t('roles.management.title')"
    :description="t('roles.management.desc')"
  >
    <template #actions>
      <AppButton variant="primary" @click="edit()">
        <template #icon><Plus /></template>
        {{ t("roles.addRole") }}
      </AppButton>
    </template>
    <DataTable
      :columns="[
        t('roles.table.role'),
        t('roles.table.cameras'),
        t('roles.table.actions'),
      ]"
      :is-empty="roles.length === 0"
      :empty="t('roles.table.noRoles')"
    >
      <tr v-for="item in roles" :key="item.name">
        <td>{{ item.name }}</td>
        <td class="roles-page__cameras">{{ describe(item.cameras) }}</td>
        <td>
          <div v-if="!BUILT_IN.includes(item.name)" class="roles-page__actions">
            <IconButton
              :label="t('roles.table.editCameras')"
              @click="edit(item.name)"
              ><Pencil
            /></IconButton>
            <IconButton
              :label="t('roles.table.deleteRole')"
              @click="((role = item.name), (deleting = true))"
              ><Trash2
            /></IconButton>
          </div>
        </td>
      </tr>
    </DataTable>
    <RoleDialog
      v-model:open="editing"
      :role="role"
      :selected="selected"
      :taken="[...BUILT_IN, ...roles.map((item) => item.name)]"
      :cameras="cameras"
      :saving="settings.saving"
      @save="save"
    />
    <ConfirmDialog
      v-model:open="deleting"
      :title="t('roles.dialog.deleteRole.title')"
      :text="
        [
          plainText(t('roles.dialog.deleteRole.warn', { role })),
          t('roles.dialog.deleteRole.desc'),
        ].join(' ')
      "
      :confirm-label="t('common:button.delete')"
      :busy="busy"
      @confirm="remove"
    />
  </PagePanel>
</template>

<style scoped>
.roles-page__cameras {
  text-transform: capitalize;
}

.roles-page__actions {
  display: inline-flex;
  gap: 4px;
}
</style>
