<script setup lang="ts">
/** Which groups from the proxy's role header give which Frigate role. */
import { computed } from "vue";
import { get } from "lodash-es";
import { Plus, Trash2 } from "@lucide/vue";
import { useT } from "@/composables/useT";
import AppButton from "@/components/ui/AppButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { setFieldValue, useFormContext } from "../context";
import ChoiceInput from "../widgets/ChoiceInput.vue";
import TagsInput from "../widgets/TagsInput.vue";

const { t } = useT(["views/settings", "config/global"]);
const form = useFormContext();

const PATH = ["header_map", "role_map"];
const hasHeader = computed(
  () => !!String(get(form.value.data, ["header_map", "role"]) ?? "").trim(),
);
const map = computed(
  () => (get(form.value.data, PATH) ?? {}) as Record<string, string[]>,
);
const roles = computed(() => {
  const known = Object.keys(form.value.config.auth?.roles ?? {});
  return [
    ...new Set([
      ...(known.length > 0 ? known : ["admin", "viewer"]),
      ...Object.keys(map.value),
    ]),
  ].sort();
});
const unused = computed(() => roles.value.filter((r) => !(r in map.value)));
const choicesFor = (role: string) =>
  roles.value
    .filter((item) => item === role || unused.value.includes(item))
    .map((value) => ({ value, label: value }));

const save = (next: Record<string, string[]>) =>
  setFieldValue(form.value, PATH, next);
const rename = (from: string, to: string) =>
  save(
    Object.fromEntries(
      Object.entries(map.value).map(([role, groups]) => [
        role === from ? to : role,
        groups,
      ]),
    ),
  );
function remove(role: string) {
  const { [role]: _, ...rest } = map.value;
  save(rest);
}
</script>

<template>
  <section v-if="hasHeader" class="role-map">
    <h4>{{ t("config/global:proxy.header_map.role_map.label") }}</h4>
    <p>{{ t("config/global:proxy.header_map.role_map.description") }}</p>
    <p v-if="Object.keys(map).length === 0">
      {{ t("configForm.roleMap.empty") }}
    </p>
    <div
      v-for="(groups, role, index) in map"
      :key="index"
      class="role-map__row"
    >
      <label>
        <span>{{ t("configForm.roleMap.roleLabel") }}</span>
        <ChoiceInput
          :label="t('configForm.roleMap.roleLabel')"
          :model-value="String(role)"
          :choices="choicesFor(String(role))"
          :disabled="form.disabled"
          @update:model-value="rename(String(role), $event)"
        />
      </label>
      <div>
        <span>{{ t("configForm.roleMap.groupsLabel") }}</span>
        <TagsInput
          :id="`role-map-${index}`"
          :label="t('configForm.roleMap.groupsLabel')"
          :schema="{}"
          :options="{}"
          :path="[...PATH, String(role)]"
          :model-value="groups"
          :disabled="form.disabled"
          @update:model-value="save({ ...map, [role]: $event as string[] })"
        />
      </div>
      <IconButton
        :label="`${t('configForm.roleMap.remove')} ${role}`"
        :disabled="form.disabled"
        @click="remove(String(role))"
      >
        <Trash2 />
      </IconButton>
    </div>
    <AppButton
      :disabled="form.disabled || unused.length === 0"
      @click="save({ ...map, [unused[0]]: [] })"
    >
      <template #icon><Plus /></template>
      {{ t("configForm.roleMap.addMapping") }}
    </AppButton>
  </section>
</template>

<style scoped>
.role-map {
  display: grid;
  justify-items: start;
  gap: 10px;

  h4 {
    font-size: var(--text-base);
    font-weight: 600;
  }

  p,
  span {
    font-size: var(--text-sm);
    color: var(--text-tertiary);
  }
}

.role-map__row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) 34px;
  gap: 12px;
  align-items: start;
  inline-size: 100%;
  max-inline-size: 42rem;

  > :is(label, div) {
    display: grid;
    gap: 6px;
  }

  > :last-child {
    margin-block-start: 22px;
  }
}
</style>
