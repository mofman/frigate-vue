/** Matches configured detector devices with the hardware that was found. */
import type { DetectionHardware } from "@/types/hardware";

/** The hardware whose units cover every one of these device strings. */
export function hardwareForDevices(
  hardware: DetectionHardware[],
  devices: string[],
): DetectionHardware | undefined {
  if (devices.length === 0) {
    return undefined;
  }

  return hardware.find((entry) =>
    devices.every((device) => resolveUnitDevice(entry, device)),
  );
}

/**
 * The unit device string a configured device refers to.
 *
 * A config may leave the index off, such as "edgetpu:usb", which the detector
 * resolves to the first unit of that kind.
 */
export function resolveUnitDevice(
  entry: DetectionHardware,
  device: string,
): string | undefined {
  const unitDevices = entry.units.map((unit) => unit.device);

  return (
    unitDevices.find((candidate) => candidate === device) ??
    unitDevices.find(
      (candidate) =>
        candidate.startsWith(`${device}:`) ||
        candidate.startsWith(`${device}.`),
    )
  );
}

/**
 * A short summary of the hardware a model runs on.
 *
 * Repeating a device is how extra inference processes are configured, so the
 * raw list reads as "openvino:NPU, openvino:NPU". Collapse it to a name and a
 * count instead.
 */
export function summarizeDevices(
  hardware: DetectionHardware[],
  devices: string[],
): string | undefined {
  if (devices.length === 0) {
    return undefined;
  }

  const known = hardwareForDevices(hardware, devices);

  if (known) {
    return devices.length > 1
      ? `${known.name} (${devices.length})`
      : known.name;
  }

  // hardware this system does not report, so fall back to the raw strings
  const counts = new Map<string, number>();
  devices.forEach((device) =>
    counts.set(device, (counts.get(device) ?? 0) + 1),
  );

  return [...counts.entries()]
    .map(([device, count]) => (count > 1 ? `${device} ×${count}` : device))
    .join(", ");
}
