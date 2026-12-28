/*
  sectionConfigs.ts: section configuration overrides

  Purpose:
  - Centralize UI configuration hints for each config section (field ordering,
    grouping, hidden/advanced fields, uiSchema overrides, and overrideFields).

  Shape:
  - Each section key maps to an object with optional `base`, `global`, and
    `camera` entries where each is a `SectionConfig` (or partial):
      {
        base?: SectionConfig;       // common defaults (typically camera-level)
        global?: Partial<SectionConfig>; // overrides for global-level UI
        camera?: Partial<SectionConfig>; // overrides for camera-level UI
      }
*/

import type { SectionConfigOverrides } from "./types";
import audio from "./audio";
import audioTranscription from "./audio_transcription";
import auth from "./auth";
import birdseye from "./birdseye";
import classification from "./classification";
import database from "./database";
import detect from "./detect";
import environmentVars from "./environment_vars";
import faceRecognition from "./face_recognition";
import ffmpeg from "./ffmpeg";
import genai from "./genai";
import live from "./live";
import logger from "./logger";
import lpr from "./lpr";
import models from "./models";
import motion from "./motion";
import mqtt from "./mqtt";
import networking from "./networking";
import notifications from "./notifications";
import objects from "./objects";
import onvif from "./onvif";
import proxy from "./proxy";
import record from "./record";
import review from "./review";
import semanticSearch from "./semantic_search";
import snapshots from "./snapshots";
import telemetry from "./telemetry";
import timestampStyle from "./timestamp_style";
import tls from "./tls";
import ui from "./ui";

export const sectionConfigs: Record<string, SectionConfigOverrides> = {
  detect,
  record,
  snapshots,
  motion,
  objects,
  review,
  audio,
  live,
  timestamp_style: timestampStyle,
  notifications,
  onvif,
  ffmpeg,
  audio_transcription: audioTranscription,
  birdseye,
  face_recognition: faceRecognition,
  lpr,
  semantic_search: semanticSearch,
  mqtt,
  ui,
  database,
  auth,
  tls,
  networking,
  proxy,
  logger,
  environment_vars: environmentVars,
  telemetry,
  models,
  genai,
  classification,
};

export type { SectionConfigOverrides } from "./types";
