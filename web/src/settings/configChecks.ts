/** Config problems the Health tab lists besides the backend's notices. */
import type { TFunction } from "i18next";
import type { HealthSeverity } from "@/types/health";
import { activeCameras, type Translate } from "@/utils/health";
import { getSectionConfig } from "./configDiff";
import type { CameraConfig, FrigateConfig } from "./configTypes";
import type { ConfigSectionData } from "./formTypes";
import { getSceneLabel } from "./modelUtil";
import { resolveMessageKey } from "./runtimeOverrides";
import { settingsLink } from "./sectionPages";
import { sectionConfigs } from "./sections";
import type {
  ConditionalMessage,
  MessageConditionContext,
} from "./sections/types";

export type ConfigCheck = {
  id: string;
  severity: HealthSeverity;
  /** what the check is about, unless it is a camera */
  scope?: string;
  camera?: string;
  text: string;
  docs?: string;
  /** settings page that fixes it */
  link?: string;
};

function healthMessages(
  section: string,
  level: "global" | "camera",
): ConditionalMessage[] {
  const config = getSectionConfig(section, level);
  return [...(config.messages ?? []), ...(config.fieldMessages ?? [])].filter(
    (message) => message.health,
  );
}

function isActive(
  message: ConditionalMessage,
  ctx: MessageConditionContext,
): boolean {
  if (!message.condition(ctx)) {
    return false;
  }

  return typeof message.health === "function" ? message.health(ctx) : true;
}

function toProblem(
  message: ConditionalMessage,
  section: string,
  ctx: MessageConditionContext,
  scope: string | undefined,
  scopeIsCamera: boolean,
  idSuffix: string,
  t: Translate,
): ConfigCheck {
  return {
    id: `config:${section}:${message.key}:${idSuffix}`,
    severity: message.severity,
    scope: scopeIsCamera ? undefined : scope,
    camera: scopeIsCamera ? scope : undefined,
    text: t(resolveMessageKey(message, ctx), {
      ns: "views/settings",
      ...(message.values ?? {}),
    }),
    docs: message.docLink,
    link: settingsLink(section, ctx.level, ctx.cameraName),
  };
}

/**
 * Whether a camera section still carries the global section's values. Only
 * keys the global block sets count: the resolved global detect leaves width
 * and height null while every camera has numbers, so a full JSON comparison
 * would never match.
 */
function inheritsGlobal(
  cameraSection: Record<string, unknown>,
  globalSection: Record<string, unknown>,
): boolean {
  return Object.entries(globalSection).every(([key, globalValue]) => {
    if (globalValue === null || globalValue === undefined) {
      return true;
    }

    const cameraValue = cameraSection[key];

    if (
      typeof globalValue === "object" &&
      !Array.isArray(globalValue) &&
      typeof cameraValue === "object" &&
      cameraValue !== null &&
      !Array.isArray(cameraValue)
    ) {
      return inheritsGlobal(
        cameraValue as Record<string, unknown>,
        globalValue as Record<string, unknown>,
      );
    }

    return JSON.stringify(cameraValue) === JSON.stringify(globalValue);
  });
}

/**
 * Every config message flagged for the Health tab, checked against the saved
 * config. The rules stay in the section configs, so the settings form and the
 * Health tab can never disagree.
 */
export function configChecks(
  config: FrigateConfig,
  t: Translate,
): ConfigCheck[] {
  const problems: ConfigCheck[] = [];
  const firedGlobally = new Set<string>();
  const cameras = activeCameras(config as never) as unknown as CameraConfig[];
  const record = config as unknown as Record<string, unknown>;

  Object.keys(sectionConfigs).forEach((section) => {
    const globalMessages = healthMessages(section, "global");

    if (globalMessages.length > 0) {
      const sectionData = record[section];
      // models is a list; every other section is one object
      const items: {
        formData: ConfigSectionData;
        scope?: string;
        idSuffix: string;
      }[] =
        section === "models" && Array.isArray(sectionData)
          ? sectionData.map((model, index) => ({
              formData: model as ConfigSectionData,
              scope: getSceneLabel(
                t as TFunction,
                (model as { scene?: string }).scene,
              ),
              idSuffix: `model${index}`,
            }))
          : [
              {
                formData: (sectionData ?? {}) as ConfigSectionData,
                idSuffix: "global",
              },
            ];

      items.forEach(({ formData, scope, idSuffix }) => {
        const ctx: MessageConditionContext = {
          fullConfig: config,
          level: "global",
          formData,
        };
        globalMessages
          .filter((message) => isActive(message, ctx))
          .forEach((message) => {
            const problem = toProblem(
              message,
              section,
              ctx,
              scope,
              false,
              idSuffix,
              t,
            );
            firedGlobally.add(`${section}:${message.key}`);
            problems.push(problem);
          });
      });
    }

    const cameraMessages = healthMessages(section, "camera");

    if (cameraMessages.length > 0) {
      const globalSection = (record[section] ?? {}) as Record<string, unknown>;

      cameras.forEach((camera) => {
        const cameraRecord = camera as unknown as Record<string, unknown>;
        const sectionData = cameraRecord[section] ?? {};
        // cameras inherit global values, so a problem the global row already
        // states would repeat once per camera; a camera that overrides the
        // section keeps its own row and link
        const inherited = inheritsGlobal(
          sectionData as Record<string, unknown>,
          globalSection,
        );
        const ctx: MessageConditionContext = {
          fullConfig: config,
          fullCameraConfig: camera,
          level: "camera",
          cameraName: camera.name,
          formData: sectionData as ConfigSectionData,
        };
        cameraMessages
          .filter((message) => isActive(message, ctx))
          .forEach((message) => {
            // camera names have no dots, so the backend can tell this suffix
            // from global and modelN when the camera is deleted
            const problem = toProblem(
              message,
              section,
              ctx,
              camera.name,
              true,
              `camera.${camera.name}`,
              t,
            );

            if (!(
              inherited && firedGlobally.has(`${section}:${message.key}`)
            )) {
              problems.push(problem);
            }
          });
      });
    }
  });

  return problems;
}
