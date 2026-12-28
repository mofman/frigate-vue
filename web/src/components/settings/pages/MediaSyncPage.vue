<script setup lang="ts">
/** Finds, and optionally removes, media files the database does not know. */
import { computed, shallowRef } from "vue";
import { http, HttpError } from "@/api/http";
import { useQuery } from "@/api/query";
import { onWsMessage } from "@/api/ws";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { showToast } from "@/composables/useToast";
import { formatMiB } from "@/utils/stats";
import { formatDateTime } from "@/utils/time";
import AppButton from "@/components/ui/AppButton.vue";
import LoadingSpinner from "@/components/ui/LoadingSpinner.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import PagePanel from "../PagePanel.vue";
import SettingRow from "../SettingRow.vue";

type Stats = {
  files_checked: number;
  orphans_found: number;
  orphans_deleted: number;
  bytes_reclaimed: number;
  aborted?: boolean;
  error?: string | null;
};
type Job = {
  status: string;
  dry_run?: boolean;
  start_time?: number | null;
  end_time?: number | null;
  error_message?: string | null;
  results?: Record<string, Stats> | null;
};

const { t } = useT(["views/settings"]);
const settings = useSettings();
const TEXT = "maintenance.sync";
const TYPES = [
  "event_snapshots",
  "event_thumbnails",
  "review_thumbnails",
  "previews",
  "exports",
  "recordings",
];

const { data: current } = useQuery<{ job: Job | null }>("media/sync/current");
const live = shallowRef<Job>();
onWsMessage<{ media_sync?: Job }>("job_state", (state) => {
  if (state?.media_sync) live.value = state.media_sync;
});
const job = computed(() => live.value ?? current.value?.job ?? undefined);
const running = computed(
  () => job.value?.status === "queued" || job.value?.status === "running",
);
const statusKey = computed(() => {
  const status = job.value?.status ?? "notRunning";
  return status === "success" ? "completed" : status;
});

/** empty stands for every kind */
const selected = shallowRef<string[]>([]);
const dryRun = shallowRef(true);
const force = shallowRef(false);
const verbose = shallowRef(false);
const starting = shallowRef(false);
const toggle = (type: string, on: boolean) => {
  const next = selected.value.filter((item) => item !== type);
  selected.value = on ? [...next, type] : next;
};
function toggleAll(on: boolean) {
  // turning "all" off leaves the first kind to go on from
  selected.value = on ? [] : [TYPES[0]];
}

async function start() {
  starting.value = true;
  try {
    await http.post("media/sync", {
      dry_run: dryRun.value,
      media_types: selected.value.length > 0 ? selected.value : ["all"],
      force: force.value,
      verbose: verbose.value,
    });
    showToast(t(`${TEXT}.started`), "success");
  } catch (error) {
    const busy = error instanceof HttpError && error.status === 409;
    showToast(t(`${TEXT}.${busy ? "alreadyRunning" : "error"}`), "error");
  } finally {
    starting.value = false;
  }
}

const time = (seconds: number) =>
  formatDateTime(seconds, {
    timezone: settings.config?.ui.timezone ?? undefined,
  });
const results = computed(() => {
  const { totals, ...kinds } = job.value?.results ?? {};
  return [
    ...Object.entries(kinds),
    ...(totals ? [["totals", totals]] : []),
  ] as [string, Stats][];
});
const rowsOf = (stats: Stats) => [
  ["filesChecked", stats.files_checked],
  ["orphansFound", stats.orphans_found],
  ["orphansDeleted", stats.orphans_deleted],
  [
    job.value?.dry_run ? "spaceToReclaim" : "spaceReclaimed",
    formatMiB(stats.bytes_reclaimed / 1024 ** 2),
  ],
];
</script>

<template>
  <PagePanel
    :title="t(`${TEXT}.title`)"
    :description="t(`${TEXT}.desc`)"
    docs="/configuration/record#syncing-media-files-with-disk"
  >
    <SettingRow :label="t(`${TEXT}.mediaTypes`)">
      <div class="media-sync__types">
        <ToggleSwitch
          :label="t(`${TEXT}.allMedia`)"
          :model-value="selected.length === 0"
          :disabled="running"
          @update:model-value="toggleAll"
        />
        <ToggleSwitch
          v-for="type in TYPES"
          :key="type"
          :label="t(`${TEXT}.${type}`)"
          :model-value="selected.length === 0 || selected.includes(type)"
          :disabled="running || selected.length === 0"
          @update:model-value="toggle(type, $event)"
        />
      </div>
    </SettingRow>
    <SettingRow
      for="sync-dry-run"
      :label="t(`${TEXT}.dryRun`)"
      :description="t(`${TEXT}.${dryRun ? 'dryRunEnabled' : 'dryRunDisabled'}`)"
    >
      <ToggleSwitch
        v-model="dryRun"
        input-id="sync-dry-run"
        hide-label
        :label="t(`${TEXT}.dryRun`)"
        :disabled="running"
      />
    </SettingRow>
    <SettingRow
      for="sync-force"
      :label="t(`${TEXT}.force`)"
      :description="t(`${TEXT}.forceDesc`)"
    >
      <ToggleSwitch
        v-model="force"
        input-id="sync-force"
        hide-label
        :label="t(`${TEXT}.force`)"
        :disabled="running"
      />
    </SettingRow>
    <SettingRow
      for="sync-verbose"
      :label="t(`${TEXT}.verbose`)"
      :description="t(`${TEXT}.verboseDesc`)"
    >
      <ToggleSwitch
        v-model="verbose"
        input-id="sync-verbose"
        hide-label
        :label="t(`${TEXT}.verbose`)"
        :disabled="running"
      />
    </SettingRow>
    <AppButton
      class="media-sync__start"
      variant="primary"
      :disabled="running || starting"
      @click="start"
      >{{ t(`${TEXT}.${running ? "running" : "start"}`) }}</AppButton
    >

    <section class="media-sync__status">
      <h3>
        {{ t(`${TEXT}.currentStatus`) }}
        <span :class="`is-${statusKey}`" role="status">
          <LoadingSpinner v-if="running" :size="14" />
          {{ t(`${TEXT}.status.${statusKey}`) }}
        </span>
      </h3>
      <dl v-if="job?.start_time">
        <dt>{{ t(`${TEXT}.startTime`) }}</dt>
        <dd>{{ time(job.start_time) }}</dd>
        <template v-if="job.end_time">
          <dt>{{ t(`${TEXT}.endTime`) }}</dt>
          <dd>{{ time(job.end_time) }}</dd>
        </template>
      </dl>
      <p v-if="job?.error_message" role="alert">{{ job.error_message }}</p>
      <div v-if="results.length > 0" class="media-sync__results">
        <div v-for="[kind, stats] in results" :key="kind">
          <h4>
            {{
              t(
                kind === "totals"
                  ? `${TEXT}.resultsFields.totals`
                  : `${TEXT}.${kind}`,
              )
            }}
          </h4>
          <dl>
            <template v-for="[name, value] in rowsOf(stats)" :key="name">
              <dt>{{ t(`${TEXT}.resultsFields.${name}`) }}</dt>
              <dd>{{ value }}</dd>
            </template>
          </dl>
          <p v-if="stats.aborted" role="alert">
            {{ t(`${TEXT}.resultsFields.aborted`) }}
          </p>
          <p v-if="stats.error" role="alert">{{ stats.error }}</p>
        </div>
      </div>
    </section>
  </PagePanel>
</template>

<style scoped>
.media-sync__types {
  padding: 4px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);
}

.media-sync__start {
  justify-self: start;
}

.media-sync__status {
  display: grid;
  gap: 12px;
  padding-block-start: 18px;
  border-block-start: 1px solid var(--glass-border);

  h3 {
    display: flex;
    justify-content: space-between;
    font-size: var(--text-base);
    font-weight: 600;

    span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 500;
      color: var(--text-secondary);

      &.is-completed {
        color: var(--success);
      }

      &.is-failed {
        color: var(--danger);
      }
    }
  }

  h4 {
    margin-block-end: 6px;
    font-size: var(--text-md);
    font-weight: 600;
  }

  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 4px 16px;
    font-size: var(--text-md);

    dt {
      color: var(--text-tertiary);
    }

    dd {
      font-variant-numeric: tabular-nums;
    }
  }

  [role="alert"] {
    font-size: var(--text-md);
    color: var(--danger);
  }
}

.media-sync__results {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 12px;

  > div {
    padding: 12px 14px;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-sm);
    background: var(--bg-elevated);
  }
}
</style>
