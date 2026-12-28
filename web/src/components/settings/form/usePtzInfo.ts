/** What a camera reports over ONVIF, asked again until it has answered. */
import { computed, onScopeDispose } from "vue";
import { useQuery } from "@/api/query";
import { useFormContext } from "./context";

type PtzInfo = {
  presets?: string[];
  profiles?: { name: string; token: string }[];
};

const RETRY_MS = 5000;

export function usePtzInfo(isReady: (info: PtzInfo) => boolean) {
  const form = useFormContext();
  const key = computed(() =>
    form.value.cameraName && form.value.cameraConfig?.onvif?.host
      ? `${form.value.cameraName}/ptz/info`
      : null,
  );
  const { data, refresh } = useQuery<PtzInfo>(key, {
    revalidateOnFocus: false,
  });
  const ready = computed(() => !!data.value && isReady(data.value));
  // the connection is made in the background after Frigate starts
  const timer = setInterval(() => {
    if (key.value && !ready.value) void refresh();
  }, RETRY_MS);
  onScopeDispose(() => clearInterval(timer));
  return {
    info: computed(() => (key.value ? data.value : undefined)),
    waiting: computed(() => key.value !== null && !ready.value),
  };
}
