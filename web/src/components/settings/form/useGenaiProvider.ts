/** The GenAI provider a field belongs to: form, file, and what it can do. */
import { computed, watch } from "vue";
import { useQuery } from "@/api/query";
import type { FieldPath } from "@/settings/fieldText";
import { useFormContext } from "./context";

type Capabilities = {
  supports_embeddings?: boolean;
  supports_transcription?: boolean;
};
export type GenaiInfo = Capabilities & {
  models?: string[];
  model_capabilities?: Record<string, Capabilities>;
};
export type GenaiEntry = {
  provider?: string;
  model?: string;
  roles?: string[];
  api_key?: string;
  base_url?: string;
  provider_options?: object;
};

export function useGenaiProvider(path: () => FieldPath) {
  const form = useFormContext();
  const name = computed(() => String(path()[0]));
  const saved = computed(
    () => form.value.config.genai?.[name.value] as GenaiEntry | undefined,
  );
  const { data, refresh } = useQuery<Record<string, GenaiInfo>>(
    "genai/models",
    { staleTime: 60_000, revalidateOnFocus: false },
  );
  watch(
    () => `${saved.value?.provider}|${saved.value?.base_url}`,
    () => void refresh(),
  );
  return {
    form,
    name,
    saved,
    entry: computed(
      () => form.value.data[name.value] as GenaiEntry | undefined,
    ),
    info: computed(() => data.value?.[name.value]),
  };
}
