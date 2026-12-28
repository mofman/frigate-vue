<script setup lang="ts">
/** Header menus for the camera and the profile being edited. */
import { computed } from "vue";
import { ChevronDown, Layers, Video } from "@lucide/vue";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { PROFILE_ELIGIBLE_SECTIONS } from "@/settings/configDiff";
import { sectionForPage } from "@/settings/pages";
import { profileColor } from "@/settings/profileColor";
import AppButton from "@/components/ui/AppButton.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";

const { t } = useT(["views/settings"]);
const settings = useSettings();

const cameraName = (name: string) =>
  settings.config?.cameras[name]?.friendly_name || name.replaceAll("_", " ");

const section = computed(() =>
  settings.page === "masksAndZones"
    ? "masksAndZones"
    : (sectionForPage(settings.page)?.section ?? ""),
);
const showProfiles = computed(
  () =>
    (settings.profileNames.length > 0 || settings.profilesEnabled) &&
    (section.value === "masksAndZones" ||
      PROFILE_ELIGIBLE_SECTIONS.has(section.value)),
);

function hasOverrides(profile: string): boolean {
  const stored = settings.cameraConfig?.profiles?.[profile];
  if (!stored) return false;
  if (section.value !== "masksAndZones") {
    return !!stored[section.value as keyof typeof stored];
  }
  const filled = (value?: object | null) =>
    !!value && Object.keys(value).length > 0;
  return (
    filled(stored.zones) ||
    filled(stored.motion?.mask) ||
    filled(stored.objects?.mask) ||
    Object.values(stored.objects?.filters ?? {}).some((item) =>
      filled(item.mask as object | undefined),
    )
  );
}
</script>

<template>
  <PopoverMenu v-if="showProfiles" width="230px">
    <template #trigger="{ popovertarget }">
      <AppButton
        compact
        :popovertarget="popovertarget"
        :aria-label="t('menu.profiles')"
      >
        <template #icon><Layers /></template>
        <span
          v-if="settings.profile"
          class="profile-dot"
          :style="{
            background: profileColor(settings.profile, settings.profileNames),
          }"
        />
        {{
          settings.profile
            ? settings.profileLabel(settings.profile)
            : t("profiles.baseConfig")
        }}
        <ChevronDown :size="12" />
      </AppButton>
    </template>
    <template #default="{ close }">
      <MenuItem
        :selected="!settings.profile"
        @click="(settings.selectProfile(undefined), close())"
        >{{ t("profiles.baseConfig") }}</MenuItem
      >
      <MenuItem
        v-for="name in settings.profileNames"
        :key="name"
        :selected="settings.profile === name"
        @click="(settings.selectProfile(name), close())"
      >
        <template #icon
          ><span
            class="profile-dot"
            :style="{ background: profileColor(name, settings.profileNames) }"
        /></template>
        {{ settings.profileLabel(name) }}
        <template v-if="!hasOverrides(name)" #hint>{{
          t("profiles.noOverrides")
        }}</template>
      </MenuItem>
    </template>
  </PopoverMenu>
  <PopoverMenu v-if="settings.camera" width="230px">
    <template #trigger="{ popovertarget }">
      <AppButton
        class="camera-picker"
        :popovertarget="popovertarget"
        :aria-label="`${t('cameraSetting.camera')}: ${cameraName(settings.camera)}`"
      >
        <template #icon><Video /></template>
        {{ cameraName(settings.camera) }}
        <ChevronDown :size="12" />
      </AppButton>
    </template>
    <template #default="{ close }">
      <MenuItem
        v-for="item in settings.cameras"
        :key="item.name"
        :selected="item.name === settings.camera"
        @click="(settings.selectCamera(item.name), close())"
        >{{ cameraName(item.name) }}</MenuItem
      >
    </template>
  </PopoverMenu>
</template>

<style scoped>
.profile-dot {
  display: inline-block;
  inline-size: 8px;
  block-size: 8px;
  border-radius: 50%;
}

.camera-picker {
  text-transform: capitalize;
}

.camera-picker :deep(.app-button__text) {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
