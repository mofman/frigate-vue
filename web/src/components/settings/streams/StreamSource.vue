<script setup lang="ts">
/** One source of a go2rtc stream, with the options of the ffmpeg module. */
import { computed, shallowRef } from "vue";
import { Eye, EyeOff, Plus, Trash2, X } from "@lucide/vue";
import { useT } from "@/composables/useT";
import {
  buildFfmpegUrl,
  parseFfmpegBaseAndExtras,
  parseFfmpegUrl,
  toggleFfmpegMode,
  type ParsedFfmpegUrl,
} from "@/settings/go2rtcFfmpeg";
import {
  hasCredentials,
  isMaskedPath,
  maskCredentials,
} from "@/utils/credentialMask";
import IconButton from "@/components/ui/IconButton.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import ChoiceInput from "../form/widgets/ChoiceInput.vue";

defineProps<{ number: number; removable: boolean }>();
const url = defineModel<string>({ required: true });
const emit = defineEmits<{ remove: [] }>();
const { t } = useT(["views/settings", "common"]);

type Track = "videos" | "audios";
const CODECS: Record<Track, [value: string, text: string][]> = {
  videos: [
    ["copy", "videoCopy"],
    ["h264", "videoH264"],
    ["h265", "videoH265"],
    ["exclude", "videoExclude"],
  ],
  audios: [
    ["copy", "audioCopy"],
    ["aac", "audioAac"],
    ["opus", "audioOpus"],
    ["pcmu", "audioPcmu"],
    ["pcma", "audioPcma"],
    ["pcm", "audioPcm"],
    ["mp3", "audioMp3"],
    ["exclude", "audioExclude"],
  ],
};
const HARDWARE = [
  ["none", "hardwareNone"],
  ["auto", "hardwareAuto"],
  ["vaapi", "hardwareVaapi"],
  ["cuda", "hardwareCuda"],
  ["v4l2m2m", "hardwareV4l2m2m"],
  ["dxva2", "hardwareDxva2"],
  ["videotoolbox", "hardwareVideotoolbox"],
];
const TRACKS = [
  { track: "videos", label: "video", add: "addVideoCodec" },
  { track: "audios", label: "audio", add: "addAudioCodec" },
] as const;
const choicesOf = (list: string[][]) =>
  list.map(([value, text]) => ({
    value,
    label: t(`go2rtcStreams.ffmpeg.${text}`),
  }));

const parsed = computed(() => parseFfmpegUrl(url.value));
const isTranscoding = (videos: string[]) =>
  videos.some((codec) => codec === "h264" || codec === "h265");

// --- address, hidden credentials included ----------------------------------
const focused = shallowRef(false);
const revealed = shallowRef(false);
const address = computed(() =>
  parsed.value.isFfmpeg
    ? [parsed.value.baseUrl, ...parsed.value.extraFragments].join("#")
    : url.value,
);
const hasSecret = computed(
  () => hasCredentials(address.value) && !isMaskedPath(address.value),
);
// never masked while it is typed in
const shown = computed(() =>
  focused.value || revealed.value || !hasSecret.value
    ? address.value
    : maskCredentials(address.value),
);
function setAddress(event: Event) {
  const text = (event.target as HTMLInputElement).value;
  url.value = parsed.value.isFfmpeg
    ? buildFfmpegUrl({ ...parsed.value, ...parseFfmpegBaseAndExtras(text) })
    : text;
}

// --- codecs ----------------------------------------------------------------
function change(changes: Partial<ParsedFfmpegUrl>) {
  const next = { ...parsed.value, ...changes };
  if (!isTranscoding(next.videos)) next.hardware = "none";
  url.value = buildFfmpegUrl(next);
}
const setCodecs = (track: Track, codecs: string[]) =>
  change({ [track]: codecs });
const setCodec = (track: Track, index: number, codec: string) =>
  setCodecs(
    track,
    // nothing to fall back to without the track
    index === 0 && codec === "exclude"
      ? ["exclude"]
      : (parsed.value[track] as string[]).with(index, codec),
  );
</script>

<template>
  <div class="stream-source">
    <header>
      <span>{{ t("go2rtcStreams.sourceNumber", { index: number }) }}</span>
      <IconButton
        v-if="removable"
        size="sm"
        :label="t('common:button.delete')"
        @click="emit('remove')"
        ><Trash2
      /></IconButton>
    </header>
    <div class="stream-source__address">
      <input
        class="control"
        type="text"
        autocomplete="off"
        spellcheck="false"
        :aria-label="t('go2rtcStreams.sourceNumber', { index: number })"
        :placeholder="t('go2rtcStreams.streamUrlPlaceholder')"
        :value="shown"
        @focus="focused = true"
        @blur="focused = false"
        @input="setAddress"
      />
      <IconButton
        v-if="hasSecret"
        :label="
          t(revealed ? 'common:label.hide' : 'common:label.show', {
            item: t('go2rtcStreams.sourceNumber', { index: number }),
          })
        "
        @click="revealed = !revealed"
      >
        <EyeOff v-if="revealed" />
        <Eye v-else />
      </IconButton>
    </div>
    <ToggleSwitch
      class="stream-source__switch"
      :label="t('go2rtcStreams.ffmpeg.useFfmpegModule')"
      :model-value="parsed.isFfmpeg"
      @update:model-value="url = toggleFfmpegMode(url, $event)"
    />
    <div v-if="parsed.isFfmpeg" class="stream-source__options">
      <div v-for="{ track, label, add } in TRACKS" :key="track">
        <h4>
          {{ t(`go2rtcStreams.ffmpeg.${label}`) }}
          <IconButton
            v-if="parsed[track][0] !== 'exclude'"
            size="sm"
            :label="t(`go2rtcStreams.ffmpeg.${add}`)"
            @click="setCodecs(track, [...parsed[track], 'copy'])"
            ><Plus
          /></IconButton>
        </h4>
        <div
          v-for="(codec, index) in parsed[track]"
          :key="index"
          class="stream-source__codec"
        >
          <ChoiceInput
            :label="`${t(`go2rtcStreams.ffmpeg.${label}`)} ${index + 1}`"
            :model-value="codec"
            :choices="
              choicesOf(CODECS[track]).filter(
                (choice) => index === 0 || choice.value !== 'exclude',
              )
            "
            @update:model-value="setCodec(track, index, $event)"
          />
          <IconButton
            v-if="index > 0"
            size="sm"
            :label="t('go2rtcStreams.ffmpeg.removeCodec')"
            @click="
              setCodecs(track, (parsed[track] as string[]).toSpliced(index, 1))
            "
            ><X
          /></IconButton>
        </div>
      </div>
      <div v-if="isTranscoding(parsed.videos)">
        <h4>{{ t("go2rtcStreams.ffmpeg.hardware") }}</h4>
        <ChoiceInput
          :label="t('go2rtcStreams.ffmpeg.hardware')"
          :model-value="parsed.hardware"
          :choices="choicesOf(HARDWARE)"
          @update:model-value="
            change({ hardware: $event as ParsedFfmpegUrl['hardware'] })
          "
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.stream-source {
  display: grid;
  gap: 8px;

  header,
  h4 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-block-size: 28px;
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-secondary);
  }
}

.stream-source__address,
.stream-source__codec {
  display: flex;
  align-items: center;
  gap: 6px;

  .control {
    flex: 1;
    min-inline-size: 0;
  }
}

.stream-source__switch {
  max-inline-size: 26rem;
  margin-inline: -10px;
}

.stream-source__options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  padding-inline-start: 12px;
  border-inline-start: 2px solid var(--glass-border);

  > div {
    display: grid;
    align-content: start;
    gap: 6px;
  }
}
</style>
