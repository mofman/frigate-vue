<script setup lang="ts">
/** Order of the cameras in Birdseye, saved as soon as one is moved. */
import { computed, shallowRef } from "vue";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import SortableList from "../../SortableList.vue";

const { t } = useT(["views/settings"]);
const settings = useSettings();

/** the new order while it is being saved */
const pending = shallowRef<string[]>();
const cameras = computed(
  () =>
    pending.value ??
    settings.cameras
      .filter((camera) => camera.birdseye?.enabled !== false)
      .sort(
        (a, b) =>
          (a.birdseye?.order ?? 0) - (b.birdseye?.order ?? 0) ||
          a.name.localeCompare(b.name),
      )
      .map((camera) => camera.name),
);
const nameOf = (name: string) =>
  settings.config?.cameras[name]?.friendly_name || name.replaceAll("_", " ");

async function reorder(names: string[]) {
  pending.value = names;
  await settings.apply(
    {
      requires_restart: 0,
      update_topic: "config/cameras/*/birdseye",
      config_data: {
        cameras: Object.fromEntries(
          names.map((name, index) => [
            name,
            { birdseye: { order: index * 10 } },
          ]),
        ),
      },
    },
    t("birdseye.cameraOrder.saved"),
  );
  pending.value = undefined;
}
</script>

<template>
  <section
    v-if="!settings.section || settings.section.level === 'global'"
    v-show="cameras.length > 1"
    class="birdseye-order"
  >
    <h4>{{ t("birdseye.cameraOrder.label") }}</h4>
    <p>{{ t("birdseye.cameraOrder.description") }}</p>
    <SortableList
      :items="cameras"
      :handle-label="t('birdseye.cameraOrder.reorderHandle')"
      :disabled="settings.saving"
      @reorder="reorder"
    >
      <template #default="{ item }">{{ nameOf(item) }}</template>
    </SortableList>
  </section>
</template>

<style scoped>
.birdseye-order {
  display: grid;
  gap: 8px;
  max-inline-size: 28rem;

  h4 {
    font-size: var(--text-base);
    font-weight: 500;
  }

  p {
    font-size: var(--text-sm);
    color: var(--text-tertiary);
  }
}

.birdseye-order :deep(.sortable-list__content) {
  text-transform: capitalize;
  font-size: var(--text-md);
}
</style>
