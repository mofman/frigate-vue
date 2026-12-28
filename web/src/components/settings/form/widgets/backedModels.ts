/** Sections whose model runs locally or on a GenAI provider. */
export const BACKED_MODELS: Record<
  string,
  { role: string; builtIn: string[]; text: string }
> = {
  semantic_search: {
    role: "embeddings",
    builtIn: ["jinav1", "jinav2"],
    text: "semanticSearchModel",
  },
  audio_transcription: {
    role: "transcribe",
    builtIn: ["whisper"],
    text: "audioTranscriptionModel",
  },
};
