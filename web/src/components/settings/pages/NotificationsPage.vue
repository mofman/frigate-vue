<script setup lang="ts">
/** The whole section for admins, only their own device for viewers. */
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import DeviceRegistration from "../notifications/DeviceRegistration.vue";
import SectionPage from "./SectionPage.vue";

const { t } = useT(["views/settings"]);
const settings = useSettings();
</script>

<template>
  <SectionPage
    v-if="settings.isAdmin"
    section="notifications"
    level="global"
    :also-saves="(key) => key.endsWith('::notifications')"
  />
  <article v-else class="notifications-page">
    <h2>{{ t("notification.title") }}</h2>
    <DeviceRegistration />
  </article>
</template>

<style scoped>
.notifications-page {
  display: grid;
  gap: 18px;

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }
}
</style>
