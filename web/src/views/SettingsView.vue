<script setup lang="ts">
/**
 * Settings: a menu beside the open page. On phones the menu is a page of its
 * own that opens into the others. Page and camera are in the url.
 */
import { computed, onScopeDispose, shallowRef, watch } from "vue";
import { onBeforeRouteLeave, useRouter } from "vue-router";
import { ArrowLeft } from "@lucide/vue";
import { i18next } from "@/i18n";
import { provideSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { useDocumentTitle, useMediaQuery } from "@/composables/useUtil";
import { pageNeedsCamera } from "@/settings/pages";
import PageHeader from "@/components/layout/PageHeader.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import IconButton from "@/components/ui/IconButton.vue";
import LoadingSpinner from "@/components/ui/LoadingSpinner.vue";
import ChangesPreview from "@/components/settings/ChangesPreview.vue";
import SettingsNav from "@/components/settings/SettingsNav.vue";
import SettingsPickers from "@/components/settings/SettingsPickers.vue";
import { customPages } from "@/components/settings/pages";
import SectionPage from "@/components/settings/pages/SectionPage.vue";

const NAMESPACES = [
  "views/settings",
  "config/global",
  "config/cameras",
  "config/groups",
  "config/validation",
  "components/dialog",
  "objects",
  "audio",
];

const { t } = useT(["views/settings", "common", "views/app"]);
const settings = provideSettings();
const router = useRouter();
const isPhone = useMediaQuery("(max-width: 768px)");

// field names fall back to the schema's, which would show for a moment
const ready = shallowRef(false);
void i18next.loadNamespaces(NAMESPACES).finally(() => (ready.value = true));

const showNav = computed(() => !isPhone.value || !settings.requested);
const showPage = computed(() => !isPhone.value || !!settings.requested);
const custom = computed(() => customPages[settings.page]);

useDocumentTitle(() =>
  showPage.value
    ? `${t(`menu.${settings.page}`)} - Frigate`
    : t("documentTitle.default"),
);

const content = shallowRef<HTMLElement | null>(null);
watch(
  () => settings.page,
  () => {
    if (isPhone.value) window.scrollTo(0, 0);
    else content.value?.scrollTo(0, 0);
  },
);

// --- leaving with unsaved edits --------------------------------------------
const leaving = shallowRef<(leave: boolean) => void>();
onBeforeRouteLeave(() => {
  if (!settings.hasDrafts) return true;
  return new Promise<boolean>((resolve) => (leaving.value = resolve));
});
function answer(leave: boolean) {
  leaving.value?.(leave);
  leaving.value = undefined;
}
async function saveAndLeave() {
  answer(await settings.save());
}
function onUnload(event: BeforeUnloadEvent) {
  if (settings.hasDrafts) event.preventDefault();
}
window.addEventListener("beforeunload", onUnload);
onScopeDispose(() => window.removeEventListener("beforeunload", onUnload));
</script>

<template>
  <div class="settings-view">
    <PageHeader
      :title="
        isPhone && settings.requested
          ? t(`menu.${settings.page}`)
          : t('common:menu.settings')
      "
    >
      <template v-if="isPhone && settings.requested" #start>
        <IconButton
          :label="t('common:button.back')"
          @click="router.push('/settings')"
        >
          <ArrowLeft />
        </IconButton>
      </template>
      <template #actions>
        <template v-if="settings.draftsElsewhere">
          <ChangesPreview :changes="settings.changes" />
          <AppButton
            :disabled="settings.saving"
            @click="settings.discardAll()"
            >{{ t("common:button.undoAll") }}</AppButton
          >
          <AppButton
            variant="primary"
            :disabled="settings.saving || settings.invalidDrafts"
            @click="settings.save()"
            >{{
              settings.saving
                ? t("common:button.savingAll")
                : t("common:button.saveAll")
            }}</AppButton
          >
        </template>
        <SettingsPickers v-if="showPage && pageNeedsCamera(settings.page)" />
      </template>
    </PageHeader>

    <LoadingSpinner
      v-if="!ready || !settings.config || !settings.user"
      class="settings-view__loading"
    />
    <div v-else class="settings-view__body">
      <SettingsNav
        v-show="showNav"
        class="settings-view__nav"
        :current="showPage ? settings.page : undefined"
      />
      <div v-if="showPage" ref="content" class="settings-view__content">
        <component :is="custom" v-if="custom" />
        <SectionPage
          v-else-if="settings.section"
          v-bind="settings.section"
          :key="settings.page"
        />
      </div>
    </div>

    <AppDialog
      :open="!!leaving"
      :title="t('dialog.unsavedChanges.title')"
      @update:open="answer(false)"
    >
      <p>{{ t("dialog.unsavedChanges.desc") }}</p>
      <template #actions>
        <AppButton @click="answer(false)">{{
          t("common:button.cancel")
        }}</AppButton>
        <AppButton @click="answer(true)">{{
          t("views/app:settings.discard")
        }}</AppButton>
        <AppButton
          variant="primary"
          :disabled="settings.saving || settings.invalidDrafts"
          @click="saveAndLeave"
          >{{ t("common:button.save") }}</AppButton
        >
      </template>
    </AppDialog>
  </div>
</template>

<style scoped>
.settings-view {
  display: flex;
  flex-direction: column;
  block-size: 100%;
  min-block-size: 0;
}

.settings-view__loading {
  margin: 48px auto;
}

.settings-view__body {
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  flex: 1;
  min-block-size: 0;
}

.settings-view__nav {
  overflow-y: auto;
  border-inline-end: 1px solid var(--glass-border);
}

.settings-view__content {
  overflow-y: auto;
  padding: 22px 28px 0;
}

/* one look for every text control, whichever widget draws it */
.settings-view :deep(.control) {
  inline-size: 100%;
  min-block-size: 36px;
  padding: 7px 10px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--glass-border);
  background: var(--bg-deep);
  font-size: var(--text-md);
  color: var(--text-primary);
}

.settings-view :deep(textarea.control) {
  resize: vertical;
  line-height: 1.5;
}

.settings-view :deep(.control:focus) {
  outline: none;
  border-color: var(--accent);
}

.settings-view :deep(.control:disabled) {
  opacity: 0.55;
}

.settings-view :deep(.control[aria-invalid="true"]) {
  border-color: var(--danger);
}

/* iOS zooms the page into any smaller control */
@media (max-width: 768px) {
  .settings-view :deep(.control) {
    font-size: 1rem;
  }
}

@media (max-width: 768px) {
  .settings-view,
  .settings-view__body {
    display: block;
    block-size: auto;
  }

  .settings-view__nav {
    border: 0;
  }

  .settings-view__content {
    overflow: visible;
    padding: 16px 14px 0;
  }
}
</style>
