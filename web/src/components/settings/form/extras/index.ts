/** Panels a section config places before or after one of its fields. */
import { defineAsyncComponent, type Component } from "vue";

export const extras: Record<string, Component | undefined> = {
  AnalyticsPreview: defineAsyncComponent(
    () => import("./AnalyticsPreview.vue"),
  ),
  BirdseyeCameraReorder: defineAsyncComponent(
    () => import("./BirdseyeOrder.vue"),
  ),
  CameraReviewStatusToggles: defineAsyncComponent(
    () => import("./ReviewStatus.vue"),
  ),
  NotificationsSettingsExtras: defineAsyncComponent(
    () => import("./NotificationSettings.vue"),
  ),
  ProxyRoleMap: defineAsyncComponent(() => import("./ProxyRoleMap.vue")),
  SemanticSearchReindex: defineAsyncComponent(
    () => import("./SemanticSearchReindex.vue"),
  ),
};
