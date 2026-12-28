<script setup lang="ts">
/** Streams of the bundled go2rtc and where each gets its video from. */
import { computed, shallowRef, useId } from "vue";
import { isEqual } from "lodash-es";
import { ChevronDown, Pencil, Plus, Trash2 } from "@lucide/vue";
import { http } from "@/api/http";
import { refetch, useQuery } from "@/api/query";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import type { ConfigSectionData } from "@/settings/formTypes";
import { maskCredentials } from "@/utils/credentialMask";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import EmptyState from "@/components/ui/EmptyState.vue";
import IconButton from "@/components/ui/IconButton.vue";
import TextField from "@/components/ui/TextField.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import PagePanel from "../PagePanel.vue";
import SaveBar from "../SaveBar.vue";
import StreamSource from "../streams/StreamSource.vue";

type Streams = Record<string, string[]>;
const KEY = "go2rtc_streams";

const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const formId = useId();

// the config hides credentials, this does not
const { data: rawPaths } = useQuery<{
  go2rtc?: { streams?: Record<string, string | string[]> };
}>("config/raw_paths", { revalidateOnFocus: false });
const saved = computed<Streams>(() =>
  Object.fromEntries(
    Object.entries(rawPaths.value?.go2rtc?.streams ?? {}).map(
      ([name, urls]) => [name, Array.isArray(urls) ? urls : [urls]],
    ),
  ),
);
const draft = computed(() => settings.drafts.get(KEY));
const streams = computed(() => (draft.value?.data as Streams) ?? saved.value);

const isMissing = (urls: string[]) => urls.every((url) => !url.trim());
function update(next: Streams) {
  if (isEqual(next, saved.value)) settings.drafts.delete(KEY);
  else {
    settings.drafts.set(KEY, {
      data: next as ConfigSectionData,
      invalid: Object.values(next).some(isMissing),
    });
  }
}
const setUrls = (name: string, urls: string[]) =>
  update({ ...streams.value, [name]: urls });

function difference(next: Streams) {
  const before = saved.value;
  return {
    changed: Object.keys(next).filter(
      (name) => !isEqual(next[name], before[name]),
    ),
    removed: Object.keys(before).filter((name) => !(name in next)),
  };
}
settings.customDrafts.set(KEY, {
  page: "systemGo2rtcStreams",
  changes(data) {
    const next = data as Streams;
    const { changed, removed } = difference(next);
    const item = (name: string, value: string | string[]) => ({
      section: "go2rtc",
      fieldPath: `go2rtc.streams.${name}`,
      value,
    });
    return [
      ...changed.map((name) => {
        const urls = next[name].map(maskCredentials);
        return item(name, urls.length === 1 ? urls[0] : urls);
      }),
      ...removed.map((name) => item(name, "")),
    ];
  },
  async save(data) {
    const next = data as Streams;
    const { changed, removed } = difference(next);
    await http.put("config/set", {
      requires_restart: 0,
      config_data: {
        go2rtc: {
          streams: {
            ...next,
            ...Object.fromEntries(removed.map((name) => [name, ""])),
          },
        },
      },
    });
    // The file is saved; go2rtc also reads it when it next starts, so a
    // running one that refuses an update is not a failure.
    const path = (name: string) => `go2rtc/streams/${encodeURIComponent(name)}`;
    await Promise.allSettled([
      ...changed
        .filter((name) => next[name][0])
        .map((name) =>
          http.put(`${path(name)}?src=${encodeURIComponent(next[name][0])}`),
        ),
      ...removed.map((name) => http.delete(path(name))),
    ]);
    await refetch("config/raw_paths");
  },
});
const changes = computed(() =>
  draft.value
    ? (settings.customDrafts.get(KEY)?.changes(draft.value.data) ?? [])
    : [],
);

// --- names -----------------------------------------------------------------
const opened = shallowRef<string[]>([]);
const naming = shallowRef<"add" | "rename">();
const target = shallowRef("");
const typed = shallowRef("");
const submitted = shallowRef(false);
const problem = computed(() => {
  const name = typed.value.trim();
  const text = "go2rtcStreams.validation";
  if (!name) return t(`${text}.nameRequired`);
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) return t(`${text}.nameInvalid`);
  const isOther = naming.value === "add" || name !== target.value;
  return isOther && name in streams.value
    ? t(`${text}.nameDuplicate`)
    : undefined;
});
function ask(kind: "add" | "rename", name = "") {
  naming.value = kind;
  target.value = name;
  typed.value = name;
  submitted.value = false;
}
function applyName() {
  submitted.value = true;
  if (problem.value) return;
  const name = typed.value.trim();
  if (naming.value === "add") {
    setUrls(name, [""]);
    opened.value = [...opened.value, name];
  } else {
    update(
      Object.fromEntries(
        Object.entries(streams.value).map(([key, urls]) => [
          key === target.value ? name : key,
          urls,
        ]),
      ),
    );
    opened.value = opened.value.map((key) =>
      key === target.value ? name : key,
    );
  }
  naming.value = undefined;
}

const deleting = shallowRef(false);
function remove() {
  const { [target.value]: _, ...rest } = streams.value;
  update(rest);
  deleting.value = false;
}
const toggle = (name: string) => {
  opened.value = opened.value.includes(name)
    ? opened.value.filter((item) => item !== name)
    : [...opened.value, name];
};
</script>

<template>
  <PagePanel
    :title="t('go2rtcStreams.title')"
    :description="t('go2rtcStreams.description')"
    docs="/troubleshooting/go2rtc"
  >
    <template #actions>
      <AppButton variant="primary" :disabled="!rawPaths" @click="ask('add')">
        <template #icon><Plus /></template>
        {{ t("go2rtcStreams.addStream") }}
      </AppButton>
    </template>
    <EmptyState
      v-if="rawPaths && Object.keys(streams).length === 0"
      :title="t('go2rtcStreams.noStreams')"
    />
    <section
      v-for="(urls, name) in streams"
      :key="name"
      class="streams-page__stream"
    >
      <header>
        <button
          type="button"
          :aria-expanded="opened.includes(name)"
          @click="toggle(name)"
        >
          <ChevronDown :size="16" />
          {{ name }}
          <small v-if="isMissing(urls)">{{
            t("go2rtcStreams.validation.urlRequired")
          }}</small>
        </button>
        <IconButton
          :label="t('go2rtcStreams.renameStream')"
          @click="ask('rename', name)"
          ><Pencil
        /></IconButton>
        <IconButton
          :label="t('go2rtcStreams.deleteStream')"
          @click="((target = name), (deleting = true))"
          ><Trash2
        /></IconButton>
      </header>
      <div v-if="opened.includes(name)" class="streams-page__sources">
        <StreamSource
          v-for="(url, index) in urls"
          :key="index"
          :model-value="url"
          :number="index + 1"
          :removable="urls.length > 1"
          @update:model-value="setUrls(name, urls.with(index, $event))"
          @remove="setUrls(name, urls.toSpliced(index, 1))"
        />
        <AppButton size="sm" @click="setUrls(name, [...urls, ''])">
          <template #icon><Plus /></template>
          {{ t("go2rtcStreams.addUrl") }}
        </AppButton>
      </div>
    </section>

    <SaveBar
      :dirty="!!draft"
      :saving="settings.saving"
      :problem="
        draft?.invalid ? t('go2rtcStreams.validation.urlRequired') : undefined
      "
      :changes="changes"
      @save="settings.save([KEY])"
      @undo="settings.drafts.delete(KEY)"
    />

    <AppDialog
      :open="!!naming"
      :title="
        t(
          naming === 'rename'
            ? 'go2rtcStreams.renameStream'
            : 'go2rtcStreams.addStream',
        )
      "
      @update:open="naming = undefined"
    >
      <form :id="formId" @submit.prevent="applyName">
        <TextField
          v-model="typed"
          :label="
            t(
              naming === 'rename'
                ? 'go2rtcStreams.newStreamName'
                : 'go2rtcStreams.streamName',
            )
          "
          :placeholder="t('go2rtcStreams.streamNamePlaceholder')"
          :hint="
            t(
              naming === 'rename'
                ? 'go2rtcStreams.renameStreamDesc'
                : 'go2rtcStreams.addStreamDesc',
            )
          "
          :error="submitted || typed !== target ? problem : undefined"
        />
      </form>
      <template #actions>
        <AppButton @click="naming = undefined">{{
          t("common:button.cancel")
        }}</AppButton>
        <AppButton type="submit" variant="primary" :form="formId">{{
          t(
            naming === "rename"
              ? "go2rtcStreams.renameStream"
              : "common:button.add",
          )
        }}</AppButton>
      </template>
    </AppDialog>
    <ConfirmDialog
      v-model:open="deleting"
      :title="t('go2rtcStreams.deleteStream')"
      :text="t('go2rtcStreams.deleteStreamConfirm', { streamName: target })"
      :confirm-label="t('go2rtcStreams.deleteStream')"
      @confirm="remove"
    />
  </PagePanel>
</template>

<style scoped>
.streams-page__stream {
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);

  header {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 8px;

    > button:first-child {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 8px;
      min-inline-size: 0;
      min-block-size: 34px;
      overflow-wrap: anywhere;
      font-size: var(--text-base);
      font-weight: 500;
      text-align: start;

      svg {
        flex-shrink: 0;
        transition: rotate 0.15s;
      }

      &[aria-expanded="false"] svg {
        rotate: -90deg;
      }
    }
  }

  small {
    font-weight: 400;
    color: var(--danger);
  }
}

.streams-page__sources {
  display: grid;
  gap: 18px;
  justify-items: stretch;
  padding: 4px 16px 16px;

  > .app-button {
    justify-self: start;
  }
}
</style>
