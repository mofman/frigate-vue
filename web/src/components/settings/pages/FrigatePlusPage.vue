<script setup lang="ts">
/** State of the Frigate+ connection; the key itself is an env variable. */
import { computed } from "vue";
import { CircleCheck, CircleX, ExternalLink } from "@lucide/vue";
import { RouterLink } from "vue-router";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { getPrimaryModel } from "@/settings/modelUtil";
import PagePanel from "../PagePanel.vue";
import SettingRow from "../SettingRow.vue";

const { t } = useT(["views/settings"]);
const settings = useSettings();

const enabled = computed(() => !!settings.config?.plus?.enabled);
const model = computed(
  () => settings.config && getPrimaryModel(settings.config)?.plus,
);
const facts = computed(() => {
  const plus = model.value;
  if (!plus) return [];
  const type = plus.isBaseModel ? "baseModel" : "userModel";
  return [
    ["baseModel", `${plus.baseModel} (${plus.width}x${plus.height})`],
    ["modelType", t(`frigatePlus.modelInfo.plusModelType.${type}`)],
    ["trainDate", new Date(plus.trainDate).toLocaleString()],
    ["supportedDetectors", plus.supportedDetectors.join(", ")],
  ];
});
</script>

<template>
  <PagePanel
    :title="t('frigatePlus.title')"
    :description="t('frigatePlus.description')"
  >
    <SettingRow
      :label="t('frigatePlus.apiKey.title')"
      :description="t('frigatePlus.apiKey.desc')"
    >
      <p class="plus-page__state" :class="{ 'is-on': enabled }">
        <CircleCheck v-if="enabled" :size="18" />
        <CircleX v-else :size="18" />
        {{
          t(
            enabled
              ? "frigatePlus.apiKey.validated"
              : "frigatePlus.apiKey.notValidated",
          )
        }}
      </p>
      <a
        v-if="!model"
        href="https://frigate.video/plus"
        target="_blank"
        rel="noopener noreferrer"
        >{{ t("frigatePlus.apiKey.plusLink") }} <ExternalLink :size="12"
      /></a>
    </SettingRow>
    <SettingRow
      v-if="enabled"
      :label="t('frigatePlus.cardTitles.currentModel')"
      :description="
        model ? undefined : t('frigatePlus.modelInfo.noModelLoaded')
      "
    >
      <dl v-if="model">
        <template v-for="[key, value] in facts" :key="key">
          <dt>{{ t(`frigatePlus.modelInfo.${key}`) }}</dt>
          <dd>{{ value }}</dd>
        </template>
      </dl>
      <RouterLink :to="settings.linkTo('systemDetectorsAndModel')">{{
        t("frigatePlus.changeInDetectorsAndModel")
      }}</RouterLink>
    </SettingRow>
    <SettingRow
      :label="t('frigatePlus.snapshotConfig.title')"
      :description="
        t('frigatePlus.snapshotConfig.desc').replace(/<[^>]+>/g, '')
      "
      docs="/plus/faq"
    >
      <table>
        <thead>
          <tr>
            <th>{{ t("frigatePlus.snapshotConfig.table.camera") }}</th>
            <th>{{ t("frigatePlus.snapshotConfig.table.snapshots") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="camera in settings.cameras" :key="camera.name">
            <td>
              {{ camera.friendly_name || camera.name.replaceAll("_", " ") }}
            </td>
            <td>
              <span
                class="plus-page__state"
                :class="{ 'is-on': camera.snapshots.enabled }"
              >
                <CircleCheck v-if="camera.snapshots.enabled" :size="18" />
                <CircleX v-else :size="18" />
                {{
                  t(
                    camera.snapshots.enabled
                      ? "cameraManagement.streams.status.on"
                      : "cameraManagement.streams.status.off",
                  )
                }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </SettingRow>
  </PagePanel>
</template>

<style scoped>
.plus-page__state {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--text-md);

  svg {
    flex-shrink: 0;
    color: var(--danger);
  }

  &.is-on svg {
    color: var(--success);
  }
}

a {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-block-start: 8px;
  font-size: var(--text-md);
  color: var(--accent-text);
}

dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 16px;
  font-size: var(--text-md);

  dt {
    color: var(--text-tertiary);
  }
}

table {
  inline-size: 100%;
  border-collapse: collapse;
  font-size: var(--text-md);
}

th {
  font-weight: 500;
  color: var(--text-tertiary);
}

:is(th, td) {
  padding: 8px 4px;
  border-block-end: 1px solid var(--glass-border);
  text-align: start;
}

td:first-child {
  text-transform: capitalize;
}
</style>
