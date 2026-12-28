/** Constants and small checks shared by the settings logic. */

/** ONNX embedding models that need a local download, unlike GenAI providers. */
export const JINA_EMBEDDING_MODELS = ["jinav1", "jinav2"] as const;

/**
 * Sentinel the backend substitutes for saved credentials (api keys,
 * passwords, secrets) in /config responses. The credential widget renders
 * this value as an empty input with a "saved, leave blank to keep" hint,
 * and stripRedactedCredentials() removes any field still equal to this
 * value before sending a config/set payload so the saved YAML value is
 * preserved. Mirror of frigate.const.REDACTED_CREDENTIAL_SENTINEL.
 */
export const REDACTED_CREDENTIAL_SENTINEL = "__FRIGATE_SAVED_CREDENTIAL__";

const REPLAY_CAMERA_PREFIX = "_replay_";

/**
 * Check if a camera name is a debug replay camera.
 *
 * @param name - The camera name to check
 * @returns true if the camera is a replay camera
 */
export function isReplayCamera(name: string): boolean {
  return name.startsWith(REPLAY_CAMERA_PREFIX);
}
