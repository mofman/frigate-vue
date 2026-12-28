/** Registers this browser for push notifications. */
import { computed, shallowRef } from "vue";
import { http } from "@/api/http";
import { useQuery } from "@/api/query";
import { useConfig } from "./useFrigate";
import { useT } from "./useT";
import { showToast } from "./useToast";

const WORKER = "/notifications-worker.js";

export const pushSupported = () =>
  "Notification" in window && window.isSecureContext;

/** iOS only offers push to apps on the Home Screen. */
export const needsHomeScreen = () =>
  window.isSecureContext &&
  /iPad|iPhone|iPod/.test(navigator.userAgent) &&
  !window.matchMedia("(display-mode: standalone)").matches;

/** Resolves once the worker runs, which subscribing needs. */
function activated(registration: ServiceWorkerRegistration) {
  const worker = registration.installing ?? registration.waiting;
  if (registration.active || !worker) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") resolve();
      if (worker.state === "redundant") reject(new Error(worker.state));
    });
  });
}

export function usePushRegistration() {
  const { t } = useT(["views/settings"]);
  const { data: config } = useConfig();
  const registration = shallowRef<ServiceWorkerRegistration>();
  const busy = shallowRef(false);

  // the server has a key once notifications are on for some camera
  const enabled = computed(
    () =>
      !!config.value?.notifications?.enabled ||
      Object.values(config.value?.cameras ?? {}).some(
        (camera) => camera.notifications?.enabled_in_config,
      ),
  );
  const { data: publicKey } = useQuery<string>(
    () => (enabled.value && pushSupported() ? "notifications/pubkey" : null),
    { revalidateOnFocus: false },
  );

  if (pushSupported()) {
    void navigator.serviceWorker
      .getRegistration(WORKER)
      .then((found) => {
        registration.value = found;
        return found?.update();
      })
      // an unreachable update does not matter, the old worker still runs
      .catch(() => undefined);
  }

  async function register() {
    if (busy.value) return;
    busy.value = true;
    let worker: ServiceWorkerRegistration | undefined;
    try {
      if ((await Notification.requestPermission()) !== "granted") return;
      worker = await navigator.serviceWorker.register(WORKER, {
        updateViaCache: "none",
      });
      await activated(worker);
      const sub = await worker.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey.value,
      });
      await http.post("notifications/register", { sub });
      registration.value = worker;
      showToast(t("notification.toast.success.registered"), "success", 8000);
    } catch {
      await worker?.unregister();
      registration.value = undefined;
      showToast(t("notification.toast.error.registerFailed"), "error");
    } finally {
      busy.value = false;
    }
  }

  async function unregister() {
    const worker = registration.value;
    if (!worker) return;
    const subscription = await worker.pushManager.getSubscription();
    await subscription?.unsubscribe();
    await worker.unregister();
    registration.value = undefined;
  }

  return {
    registration,
    busy,
    canRegister: computed(() => enabled.value && !!publicKey.value),
    register,
    unregister,
  };
}
