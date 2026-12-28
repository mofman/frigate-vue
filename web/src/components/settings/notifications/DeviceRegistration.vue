<script setup lang="ts">
/** Push registration of this device, and pausing single cameras. */
import { computed } from "vue";
import { sendWs } from "@/api/ws";
import { useSettings } from "@/composables/useSettings";
import {
  needsHomeScreen,
  pushSupported,
  usePushRegistration,
} from "@/composables/usePushRegistration";
import { useT } from "@/composables/useT";
import AppButton from "@/components/ui/AppButton.vue";
import MessageBox from "../form/MessageBox.vue";
import CameraSuspension from "./CameraSuspension.vue";

const { t } = useT(["views/settings"]);
const settings = useSettings();
const { registration, busy, canRegister, register, unregister } =
  usePushRegistration();

const supported = pushSupported();
const homeScreen = needsHomeScreen();
const cameras = computed(() =>
  settings.cameras.filter((camera) => camera.notifications?.enabled_in_config),
);
</script>

<template>
  <section class="device-registration">
    <h3>{{ t("notification.deviceSpecific") }}</h3>
    <p>{{ t("notification.notificationSettings.desc") }}</p>
    <MessageBox
      v-if="!supported"
      severity="warning"
      :docs="
        homeScreen
          ? '/configuration/notifications'
          : '/configuration/authentication'
      "
    >
      {{
        t(
          homeScreen
            ? "notification.notificationUnavailable.descPwa"
            : "notification.notificationUnavailable.desc",
        )
      }}
    </MessageBox>
    <div v-else class="device-registration__actions">
      <AppButton v-if="registration" @click="unregister">{{
        t("notification.unregisterDevice")
      }}</AppButton>
      <AppButton
        v-else
        variant="primary"
        :disabled="busy || !canRegister"
        @click="register"
        >{{ t("notification.registerDevice") }}</AppButton
      >
      <AppButton
        v-if="settings.isAdmin && registration"
        @click="sendWs('notification_test', 'notification_test')"
        >{{ t("notification.sendTestNotification") }}</AppButton
      >
    </div>
  </section>
  <section
    v-if="settings.isAdmin && cameras.length > 0"
    class="device-registration"
  >
    <h3>{{ t("notification.globalSettings.title") }}</h3>
    <p>{{ t("notification.globalSettings.desc") }}</p>
    <ul>
      <li v-for="camera in cameras" :key="camera.name">
        <CameraSuspension :camera="camera" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
.device-registration {
  display: grid;
  gap: 10px;

  h3 {
    font-size: var(--text-base);
    font-weight: 600;
  }

  p {
    max-inline-size: 70ch;
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }

  ul {
    display: grid;
    max-inline-size: 42rem;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-sm);
    background: var(--bg-elevated);
  }

  li + li {
    border-block-start: 1px solid var(--glass-border);
  }
}

.device-registration__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
