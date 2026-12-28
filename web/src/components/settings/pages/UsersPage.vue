<script setup lang="ts">
/** The accounts that can sign in, and the role of each. */
import { computed, shallowRef } from "vue";
import { KeyRound, Plus, Trash2, UserCog } from "@lucide/vue";
import { errorMessage, http } from "@/api/http";
import { useQuery } from "@/api/query";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import { plainText } from "@/settings/plainText";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import IconButton from "@/components/ui/IconButton.vue";
import SelectField from "@/components/ui/SelectField.vue";
import CreateUserDialog, {
  type NewUser,
} from "@/components/setup/CreateUserDialog.vue";
import SetPasswordDialog from "@/components/setup/SetPasswordDialog.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import DataTable from "../DataTable.vue";
import PagePanel from "../PagePanel.vue";

type User = { username: string; role?: string };
type Action = "create" | "password" | "role" | "delete";

const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const { data: users, error: loadError, refresh } = useQuery<User[]>("users");

const authEnabled = computed(() => settings.config?.auth?.enabled !== false);
const roleName = (role = "viewer") =>
  role === "admin" || role === "viewer" ? t(`common:role.${role}`) : role;
const roles = computed(() =>
  [
    ...new Set([
      "admin",
      "viewer",
      ...Object.keys(settings.config?.auth?.roles ?? {}),
    ]),
  ].map((value) => ({ value, label: roleName(value) })),
);

// --- one dialog at a time --------------------------------------------------
const action = shallowRef<Action>();
const user = shallowRef("");
const role = shallowRef("viewer");
const busy = shallowRef(false);
const problem = shallowRef<string>();

function open(next: Action, target?: User) {
  action.value = next;
  user.value = target?.username ?? "";
  role.value = target?.role || "viewer";
  problem.value = undefined;
}
const isOpen = (name: Action) => action.value === name;
const close = () => (action.value = undefined);

async function run(
  request: () => Promise<unknown>,
  text: { done: string; failed: string },
  name = user.value,
) {
  busy.value = true;
  problem.value = undefined;
  try {
    await request();
    await refresh();
    showToast(t(`users.toast.success.${text.done}`, { user: name }), "success");
    close();
  } catch (error) {
    // stays open, so nothing typed is lost
    problem.value = t(`users.toast.error.${text.failed}`, {
      errorMessage: errorMessage(error),
    });
  } finally {
    busy.value = false;
  }
}

const path = () => `users/${encodeURIComponent(user.value)}`;
const create = (created: NewUser) =>
  run(
    () => http.post("users", created),
    { done: "createUser", failed: "createUserFailed" },
    created.username,
  );
const setPassword = (password: string) =>
  run(() => http.put(`${path()}/password`, { password }), {
    done: "updatePassword",
    failed: "setPasswordFailed",
  });
const setRole = () =>
  run(() => http.put(`${path()}/role`, { role: role.value }), {
    done: "roleUpdated",
    failed: "roleUpdateFailed",
  });
const remove = () =>
  run(() => http.delete(path()), {
    done: "deleteUser",
    failed: "deleteUserFailed",
  });

const roleHint = computed(() => {
  const known = role.value === "admin" || role.value === "viewer";
  return t(
    `users.dialog.changeRole.roleInfo.${known ? role.value : "custom"}Desc`,
  );
});
</script>

<template>
  <PagePanel
    :title="t('users.management.title')"
    :description="
      [
        t('users.management.desc'),
        authEnabled ? '' : t('users.management.authDisabled'),
      ].join(' ')
    "
  >
    <template v-if="authEnabled" #actions>
      <AppButton variant="primary" @click="open('create')">
        <template #icon><Plus /></template>
        {{ t("users.addUser") }}
      </AppButton>
    </template>
    <EmptyState
      v-if="loadError && !users"
      :title="t('common:error.title')"
      :description="errorMessage(loadError)"
    />
    <DataTable
      v-else
      :columns="[
        t('users.table.username'),
        t('users.table.role'),
        t('users.table.actions'),
      ]"
      :is-empty="users?.length === 0"
      :empty="t('users.table.noUsers')"
    >
      <tr v-for="item in users" :key="item.username">
        <td>{{ item.username }}</td>
        <td>{{ roleName(item.role) }}</td>
        <td>
          <div class="users-page__actions">
            <IconButton
              v-if="item.username !== 'admin'"
              :label="t('users.table.changeRole')"
              @click="open('role', item)"
              ><UserCog
            /></IconButton>
            <IconButton
              v-if="authEnabled"
              :label="t('users.table.password')"
              @click="open('password', item)"
              ><KeyRound
            /></IconButton>
            <IconButton
              v-if="item.username !== 'admin'"
              :label="t('users.table.deleteUser')"
              @click="open('delete', item)"
              ><Trash2
            /></IconButton>
          </div>
        </td>
      </tr>
    </DataTable>

    <CreateUserDialog
      :open="isOpen('create')"
      :saving="busy"
      :error="problem"
      @update:open="close"
      @create="create"
    />
    <SetPasswordDialog
      :open="isOpen('password')"
      :saving="busy"
      :error="problem"
      @update:open="close"
      @save="setPassword"
    />
    <AppDialog
      :open="isOpen('role')"
      :title="t('users.dialog.changeRole.title')"
      @update:open="close"
    >
      <p>
        {{ plainText(t("users.dialog.changeRole.desc", { username: user })) }}
      </p>
      <SelectField
        v-model="role"
        :label="t('common:role.title')"
        :options="roles"
        :hint="roleHint"
      />
      <p v-if="problem" class="users-page__problem" role="alert">
        {{ problem }}
      </p>
      <template #actions>
        <AppButton @click="close">{{ t("common:button.cancel") }}</AppButton>
        <AppButton variant="primary" :disabled="busy" @click="setRole">{{
          t("common:button.save")
        }}</AppButton>
      </template>
    </AppDialog>
    <ConfirmDialog
      :open="isOpen('delete')"
      :title="t('users.dialog.deleteUser.title')"
      :text="
        problem ??
        [
          plainText(t('users.dialog.deleteUser.warn', { username: user })),
          t('users.dialog.deleteUser.desc'),
        ].join(' ')
      "
      :confirm-label="t('common:button.delete')"
      :busy="busy"
      @update:open="close"
      @confirm="remove"
    />
  </PagePanel>
</template>

<style scoped>
.users-page__actions {
  display: inline-flex;
  gap: 4px;
}

.users-page__problem {
  font-size: var(--text-md);
  color: var(--danger);
}
</style>
