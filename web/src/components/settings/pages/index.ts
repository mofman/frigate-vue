/** Pages that are more than the form of one config section. */
import { defineAsyncComponent, type Component } from "vue";
import type { SettingsPage } from "@/settings/pages";

export const customPages: Partial<Record<SettingsPage, Component>> = {
  cameraManagement: defineAsyncComponent(() => import("./CamerasPage.vue")),
  frigateplus: defineAsyncComponent(() => import("./FrigatePlusPage.vue")),
  masksAndZones: defineAsyncComponent(() => import("./MasksAndZonesPage.vue")),
  mediaSync: defineAsyncComponent(() => import("./MediaSyncPage.vue")),
  motionTuner: defineAsyncComponent(() => import("./MotionTunerPage.vue")),
  notifications: defineAsyncComponent(() => import("./NotificationsPage.vue")),
  profiles: defineAsyncComponent(() => import("./ProfilesPage.vue")),
  regionGrid: defineAsyncComponent(() => import("./RegionGridPage.vue")),
  roles: defineAsyncComponent(() => import("./RolesPage.vue")),
  systemGo2rtcStreams: defineAsyncComponent(() => import("./StreamsPage.vue")),
  triggers: defineAsyncComponent(() => import("./TriggersPage.vue")),
  uiSettings: defineAsyncComponent(() => import("./UiSettingsPage.vue")),
  users: defineAsyncComponent(() => import("./UsersPage.vue")),
};
