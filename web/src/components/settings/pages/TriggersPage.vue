<script setup lang="ts">
/** Actions that run when an object looks or reads like an example. */
import { computed, onScopeDispose, shallowRef, watch } from "vue";
import { Pencil, Plus, Trash2 } from "@lucide/vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { http } from "@/api/http";
import { useQuery } from "@/api/query";
import { onWsMessage } from "@/api/ws";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { plainText } from "@/settings/plainText";
import type { Trigger } from "@/types/trigger";
import { formatDateTime } from "@/utils/time";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import DataTable from "../DataTable.vue";
import MessageBox from "../form/MessageBox.vue";
import PagePanel from "../PagePanel.vue";
import TriggerDialog from "../triggers/TriggerDialog.vue";

type Status = {
  triggers: Record<
    string,
    { last_triggered: number | null; triggering_event_id: string | null }
  >;
};

const { t } = useT(["views/settings", "common", "views/explore"]);
const settings = useSettings();
const route = useRoute();
const router = useRouter();

const camera = computed(() => settings.camera ?? "");
const cameraLabel = computed(
  () =>
    settings.cameraConfig?.friendly_name || camera.value.replaceAll("_", " "),
);
const searchEnabled = computed(
  () => settings.config?.semantic_search?.enabled === true,
);
const triggers = computed<Trigger[]>(() =>
  Object.entries(settings.cameraConfig?.semantic_search?.triggers ?? {}).map(
    ([name, trigger]) => ({ ...trigger, name }),
  ),
);
const labelOf = (trigger: Trigger) =>
  trigger.friendly_name
    ? `${trigger.friendly_name} (${trigger.name})`
    : trigger.name;

// --- when each last fired --------------------------------------------------
const { data: status, refresh } = useQuery<Status>(
  () =>
    searchEnabled.value && triggers.value.length > 0
      ? `triggers/status/${camera.value}`
      : null,
  { revalidateOnFocus: false },
);
const statusOf = (name: string) => status.value?.triggers?.[name];
const time = (seconds: number) =>
  formatDateTime(seconds, {
    timezone: settings.config?.ui.timezone ?? undefined,
  });

const FLASH_MS = 3000;
const firing = shallowRef<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
onWsMessage<{ name?: string; camera?: string }>("triggers", (message) => {
  if (!message?.name || message.camera !== camera.value) return;
  void refresh();
  firing.value = message.name;
  clearTimeout(timer);
  timer = setTimeout(() => (firing.value = undefined), FLASH_MS);
});
onScopeDispose(() => clearTimeout(timer));

// --- changes ---------------------------------------------------------------
const editing = shallowRef(false);
const deleting = shallowRef(false);
const selected = shallowRef<Trigger>();
const busy = shallowRef(false);
watch(camera, () => {
  editing.value = false;
  deleting.value = false;
});

/** The embedding endpoints can also refuse with a normal answer. */
async function embedding(request: Promise<unknown>) {
  const result = (await request) as {
    success?: boolean;
    message?: string;
  } | null;
  if (!result?.success) throw new Error(result?.message);
}
const embeddingPath = (name: string) =>
  `trigger/embedding/${camera.value}/${encodeURIComponent(name)}`;
const write = (changes: Record<string, unknown>, message: string) =>
  settings.apply(
    {
      requires_restart: 0,
      update_topic: `config/cameras/${camera.value}/semantic_search`,
      config_data: {
        cameras: { [camera.value]: { semantic_search: { triggers: changes } } },
      },
    },
    message,
  );

async function save(trigger: Trigger) {
  const { name, ...stored } = trigger;
  const before = triggers.value.find(
    (item) => item.name === selected.value?.name,
  );
  const renamed = !!before && before.name !== name;
  const body = {
    type: trigger.type,
    data: trigger.data,
    threshold: trigger.threshold,
  };
  busy.value = true;
  try {
    await embedding(
      before && !renamed
        ? http.put(embeddingPath(name), body)
        : http.post(
            `trigger/embedding?camera_name=${camera.value}&name=${encodeURIComponent(name)}`,
            body,
          ),
    );
    const done = await write(
      { ...(renamed ? { [before.name]: "" } : {}), [name]: stored },
      t(
        `triggers.toast.success.${before ? "updateTrigger" : "createTrigger"}`,
        {
          name: labelOf(trigger),
        },
      ),
    );
    // last, so a failure on the way never loses the trigger
    if (done && renamed) {
      await embedding(http.delete(embeddingPath(before.name)));
    }
    if (done) editing.value = false;
  } catch (error) {
    settings.toastError(error);
  } finally {
    busy.value = false;
  }
}

async function remove() {
  const trigger = selected.value;
  if (!trigger) return;
  busy.value = true;
  try {
    await embedding(http.delete(embeddingPath(trigger.name)));
    await write(
      { [trigger.name]: "" },
      t("triggers.toast.success.deleteTrigger", { name: labelOf(trigger) }),
    );
  } catch (error) {
    settings.toastError(error);
  } finally {
    busy.value = false;
    deleting.value = false;
  }
}
function edit(trigger?: Trigger) {
  selected.value = trigger;
  editing.value = true;
}

// Explore links here with an object to look for
watch(
  () =>
    [route.query.event_id, settings.cameraConfig, searchEnabled.value] as const,
  ([event, ready, enabled]) => {
    if (typeof event !== "string" || !ready || !enabled) return;
    edit({
      enabled: true,
      name: "",
      type: "thumbnail",
      data: event,
      threshold: 0.5,
      actions: [],
    });
    const { event_id: _, ...query } = route.query;
    void router.replace({ query });
  },
  { immediate: true, flush: "post" },
);
</script>

<template>
  <PagePanel
    :title="t('triggers.management.title')"
    :description="t('triggers.management.desc', { camera: cameraLabel })"
    :docs="searchEnabled ? '/configuration/semantic_search' : undefined"
  >
    <template v-if="searchEnabled" #actions>
      <AppButton variant="primary" :disabled="busy" @click="edit()">
        <template #icon><Plus /></template>
        {{ t("triggers.addTrigger") }}
      </AppButton>
    </template>
    <MessageBox
      v-if="settings.config && !searchEnabled"
      severity="warning"
      docs="/configuration/semantic_search"
      >{{ t("triggers.semanticSearch.desc") }}</MessageBox
    >
    <DataTable
      v-else
      :columns="[
        t('triggers.table.name'),
        t('triggers.table.type'),
        t('triggers.table.lastTriggered'),
        t('triggers.table.actions'),
      ]"
      :is-empty="triggers.length === 0"
      :empty="t('triggers.table.noTriggers')"
    >
      <tr
        v-for="trigger in triggers"
        :key="trigger.name"
        :class="{
          'is-firing': firing === trigger.name,
          'is-off': !trigger.enabled,
        }"
      >
        <td>{{ trigger.friendly_name || trigger.name }}</td>
        <td>{{ t(`triggers.type.${trigger.type}`) }}</td>
        <td>
          <component
            :is="
              statusOf(trigger.name)?.triggering_event_id ? RouterLink : 'span'
            "
            :to="`/explore?event_id=${statusOf(trigger.name)?.triggering_event_id}`"
            :title="
              statusOf(trigger.name)?.triggering_event_id
                ? t('views/explore:details.item.button.viewInExplore')
                : undefined
            "
          >
            {{
              statusOf(trigger.name)?.last_triggered
                ? time(statusOf(trigger.name)!.last_triggered!)
                : t("common:time.never")
            }}
          </component>
        </td>
        <td>
          <div class="triggers-page__actions">
            <IconButton
              :label="t('triggers.table.edit')"
              :disabled="busy"
              @click="edit(trigger)"
              ><Pencil
            /></IconButton>
            <IconButton
              :label="t('triggers.table.deleteTrigger')"
              :disabled="busy"
              @click="((selected = trigger), (deleting = true))"
              ><Trash2
            /></IconButton>
          </div>
        </td>
      </tr>
    </DataTable>
    <TriggerDialog
      v-model:open="editing"
      :camera="camera"
      :camera-label="cameraLabel"
      :trigger="selected"
      :existing="triggers"
      :can-notify="!!settings.cameraConfig?.notifications?.enabled_in_config"
      :saving="busy"
      @save="save"
    />
    <ConfirmDialog
      v-model:open="deleting"
      :title="t('triggers.dialog.deleteTrigger.title')"
      :text="
        selected
          ? plainText(
              t('triggers.dialog.deleteTrigger.desc', {
                triggerName: labelOf(selected),
              }),
            )
          : ''
      "
      :confirm-label="t('common:button.delete')"
      :busy="busy"
      @confirm="remove"
    />
  </PagePanel>
</template>

<style scoped>
tr {
  transition: background 0.5s;

  &.is-firing {
    background: var(--accent-surface);
  }

  &.is-off {
    color: var(--text-tertiary);
  }
}

a {
  color: var(--accent-text);
}

.triggers-page__actions {
  display: inline-flex;
  gap: 4px;
}
</style>
