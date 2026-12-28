<script setup lang="ts">
/** Grouped menu of every settings page, with dots for overrides and edits. */
import { computed, reactive, watch } from "vue";
import { ChevronRight } from "@lucide/vue";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { getOverriddenSections } from "@/settings/overrides";
import {
  sectionForPage,
  SETTINGS_GROUPS,
  VIEWER_PAGES,
  type SettingsPage,
} from "@/settings/pages";
import { profileColor } from "@/settings/profileColor";
import { parseDraftKey } from "@/settings/sectionForm";

defineProps<{ current?: SettingsPage }>();
const { t } = useT(["views/settings", "common"]);
const settings = useSettings();

const groups = computed(() =>
  SETTINGS_GROUPS.map((group) => ({
    label: group.label,
    pages: (group.views as readonly SettingsPage[]).filter(
      (page) => settings.isAdmin || VIEWER_PAGES.includes(page),
    ),
  })).filter((group) => group.pages.length > 0),
);

const open = reactive(new Set<string>());
watch(
  () => settings.page,
  (page) => {
    const group = groups.value.find((item) => item.pages.includes(page));
    if (group) open.add(group.label);
  },
  { immediate: true },
);
const toggle = (label: string) =>
  open.has(label) ? open.delete(label) : open.add(label);

const cameraName = computed(
  () =>
    settings.cameraConfig?.friendly_name ||
    settings.camera?.replaceAll("_", " "),
);

const edited = computed(() => {
  const pages = new Set<string | undefined>();
  for (const key of settings.drafts.keys()) {
    const { cameraName: name } = parseDraftKey(key);
    if (!name || name === settings.camera) pages.add(settings.pageFor(key));
  }
  return pages;
});
const overridden = computed(() =>
  getOverriddenSections(settings.config, settings.camera, settings.schema),
);

function overrideDot(page: SettingsPage) {
  const target = sectionForPage(page);
  if (target?.level !== "camera") return undefined;
  const { profile } = settings;
  const stored = profile && settings.cameraConfig?.profiles?.[profile];
  if (stored && stored[target.section as keyof typeof stored]) {
    return {
      color: profileColor(profile, settings.profileNames),
      title: t("menuDot.overrideProfile", {
        profile: settings.profileLabel(profile),
      }),
    };
  }
  return overridden.value.includes(target.section)
    ? { color: "var(--accent)", title: t("menuDot.overrideGlobal") }
    : undefined;
}
</script>

<template>
  <nav class="settings-nav" :aria-label="t('common:menu.settings')">
    <section v-for="group in groups" :key="group.label">
      <button
        v-if="group.pages.length > 1"
        type="button"
        class="settings-nav__group"
        :aria-expanded="open.has(group.label)"
        @click="toggle(group.label)"
      >
        <span>
          {{ t(`menu.${group.label}`) }}
          <small v-if="group.label === 'cameras' && cameraName">{{
            cameraName
          }}</small>
        </span>
        <ChevronRight :size="16" aria-hidden="true" />
      </button>
      <ul v-if="group.pages.length === 1 || open.has(group.label)">
        <li v-for="page in group.pages" :key="page">
          <RouterLink
            :to="settings.linkTo(page)"
            :class="{ 'is-single': group.pages.length === 1 }"
            :aria-current="page === current ? 'page' : undefined"
          >
            {{ t(`menu.${page}`) }}
            <span class="settings-nav__dots">
              <span
                v-if="overrideDot(page)"
                role="img"
                :style="{ background: overrideDot(page)?.color }"
                :title="overrideDot(page)?.title"
                :aria-label="overrideDot(page)?.title"
              />
              <span
                v-if="edited.has(page)"
                role="img"
                class="is-edited"
                :title="t('menuDot.unsaved')"
                :aria-label="t('menuDot.unsaved')"
              />
            </span>
          </RouterLink>
        </li>
      </ul>
    </section>
  </nav>
</template>

<style scoped>
.settings-nav {
  display: grid;
  align-content: start;
  gap: 4px;
  padding: 14px 10px 24px;
}

.settings-nav__group {
  display: flex;
  align-items: center;
  justify-content: space-between;
  inline-size: 100%;
  min-block-size: 36px;
  padding-inline: 10px;
  border-radius: var(--radius-xs);
  font-size: var(--text-md);
  font-weight: 600;
  text-align: start;
  color: var(--text-secondary);

  &:hover {
    color: var(--text-primary);
    background: var(--bg-surface);
  }

  small {
    display: block;
    font-weight: 400;
    font-size: var(--text-xs);
    color: var(--text-tertiary);
    text-transform: capitalize;
  }

  svg {
    flex-shrink: 0;
    transition: rotate var(--dur);
  }

  &[aria-expanded="true"] svg {
    rotate: 90deg;
  }
}

a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-block-size: 32px;
  padding: 6px 10px 6px 20px;
  border-radius: var(--radius-xs);
  font-size: var(--text-md);
  color: var(--text-secondary);

  &:hover {
    background: var(--bg-surface);
    color: var(--text-primary);
  }

  &.is-single {
    min-block-size: 36px;
    padding-inline-start: 10px;
    font-weight: 600;
  }

  &[aria-current] {
    background: var(--selected-surface);
    color: var(--text-primary);
  }
}

.settings-nav__dots {
  display: inline-flex;
  gap: 5px;

  span {
    inline-size: 7px;
    block-size: 7px;
    border-radius: 50%;
  }

  .is-edited {
    background: var(--warning);
  }
}

@media (max-width: 768px) {
  .settings-nav__group,
  a,
  a.is-single {
    min-block-size: 44px;
    font-size: var(--text-base);
  }
}
</style>
