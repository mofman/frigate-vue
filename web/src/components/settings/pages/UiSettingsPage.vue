<script setup lang="ts">
/** Preferences of this browser. Nothing here touches the config file. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import { usePersistedRef } from "@/composables/useUtil";
import SegmentedToggle from "@/components/ui/SegmentedToggle.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import ChoiceInput from "../form/widgets/ChoiceInput.vue";
import PagePanel from "../PagePanel.vue";
import SettingRow from "../SettingRow.vue";

const { t } = useT(["views/settings", "views/app"]);

// the keys the views themselves use
const streaming = usePersistedRef<"smart" | "continuous">(
  "dashboard-streaming",
  "smart",
);
const layout = usePersistedRef<"grid" | "list">("dashboard-layout", "grid");
const lowBandwidth = usePersistedRef("stage-low-bandwidth", false);
const playInBackground = usePersistedRef("stage-background", false);
const playbackRate = usePersistedRef("playback-rate", 1);

const RATES = [0.5, 1, 2, 4, 8, 16];
const streamingOptions = computed(() => [
  {
    value: "smart" as const,
    label: t("views/app:dashboard.smartStreaming"),
    text: true,
  },
  {
    value: "continuous" as const,
    label: t("views/app:dashboard.continuousStreaming"),
    text: true,
  },
]);
const layoutOptions = computed(() => [
  {
    value: "grid" as const,
    label: t("views/app:dashboard.fitAll"),
    text: true,
  },
  { value: "list" as const, label: t("views/app:dashboard.list"), text: true },
]);
</script>

<template>
  <PagePanel
    :title="t('general.title')"
    :description="t('views/app:settings.uiDesc')"
  >
    <h3>{{ t("general.liveDashboard.title") }}</h3>
    <SettingRow
      :label="t('views/app:dashboard.streaming')"
      :description="t('views/app:settings.streamingDesc')"
    >
      <SegmentedToggle
        v-model="streaming"
        :label="t('views/app:dashboard.streaming')"
        :options="streamingOptions"
      />
    </SettingRow>
    <SettingRow
      :label="t('views/app:dashboard.layout')"
      :description="t('views/app:settings.layoutDesc')"
    >
      <SegmentedToggle
        v-model="layout"
        :label="t('views/app:dashboard.layout')"
        :options="layoutOptions"
      />
    </SettingRow>
    <SettingRow
      for="ui-low-bandwidth"
      :label="t('views/app:player.lowBandwidth')"
      :description="t('views/app:settings.lowBandwidthDesc')"
    >
      <ToggleSwitch
        v-model="lowBandwidth"
        input-id="ui-low-bandwidth"
        hide-label
        :label="t('views/app:player.lowBandwidth')"
      />
    </SettingRow>
    <SettingRow
      for="ui-background"
      :label="t('views/app:player.playInBackground')"
      :description="t('views/app:settings.playInBackgroundDesc')"
    >
      <ToggleSwitch
        v-model="playInBackground"
        input-id="ui-background"
        hide-label
        :label="t('views/app:player.playInBackground')"
      />
    </SettingRow>

    <h3>{{ t("general.recordingsViewer.title") }}</h3>
    <SettingRow
      for="ui-playback-rate"
      :label="t('general.recordingsViewer.defaultPlaybackRate.label')"
      :description="t('general.recordingsViewer.defaultPlaybackRate.desc')"
    >
      <ChoiceInput
        id="ui-playback-rate"
        :label="t('general.recordingsViewer.defaultPlaybackRate.label')"
        :model-value="String(playbackRate)"
        :choices="
          RATES.map((rate) => ({ value: String(rate), label: `${rate}x` }))
        "
        @update:model-value="playbackRate = Number($event)"
      />
    </SettingRow>
  </PagePanel>
</template>

<style scoped>
h3 {
  padding-block-end: 8px;
  border-block-end: 1px solid var(--glass-border);
  font-size: var(--text-base);
  font-weight: 600;
}
</style>
