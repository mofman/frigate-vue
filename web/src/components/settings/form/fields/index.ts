/** Purpose-built fields by the names the section configs use. */
import { defineAsyncComponent, type Component } from "vue";

// several of these contain a SchemaField, which imports this file
export const customFields: Record<string, Component | undefined> = {
  CameraInputsField: defineAsyncComponent(() => import("./CameraInputs.vue")),
  KnownPlatesField: defineAsyncComponent(() => import("./KnownPlates.vue")),
  LiveStreamsField: defineAsyncComponent(() => import("./LiveStreams.vue")),
  LiveTranscodeField: defineAsyncComponent(() => import("./LiveTranscode.vue")),
  ModelsField: defineAsyncComponent(() => import("./DetectionModels.vue")),
  ReplaceRulesField: defineAsyncComponent(() => import("./ReplaceRules.vue")),
};
