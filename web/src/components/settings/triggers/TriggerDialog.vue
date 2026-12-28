<script setup lang="ts">
/** Creates or changes a trigger. */
import { computed, shallowRef, useId, watch } from "vue";
import { baseUrl } from "@/api/baseUrl";
import { useQuery } from "@/api/query";
import { useT } from "@/composables/useT";
import type { Trigger, TriggerAction } from "@/types/trigger";
import { idFromName } from "@/utils/cameraWizard";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import SelectField from "@/components/ui/SelectField.vue";
import TextField from "@/components/ui/TextField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";

const props = defineProps<{
  camera: string;
  cameraLabel: string;
  /** what to start from: a saved trigger, or an object to look for */
  trigger?: Trigger;
  existing: Trigger[];
  canNotify: boolean;
  saving: boolean;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ save: [trigger: Trigger] }>();
const { t } = useT(["views/settings", "common", "components/dialog"]);
const formId = useId();
const FORM = "triggers.dialog.form";

const isSaved = computed(() =>
  props.existing.some((item) => item.name === props.trigger?.name),
);
const friendlyName = shallowRef("");
const typedId = shallowRef<string>();
const id = computed({
  get: () =>
    typedId.value ??
    (friendlyName.value.trim()
      ? idFromName(friendlyName.value, "trigger")
      : ""),
  set: (value) => (typedId.value = value),
});
const enabled = shallowRef(true);
const type = shallowRef<Trigger["type"]>("description");
const content = shallowRef("");
const threshold = shallowRef("0.5");
const actions = shallowRef<TriggerAction[]>([]);
const submitted = shallowRef(false);
const search = shallowRef("");

watch(
  open,
  (value) => {
    if (!value) return;
    const { trigger } = props;
    friendlyName.value =
      trigger?.friendly_name || (isSaved.value ? (trigger?.name ?? "") : "");
    typedId.value = isSaved.value ? trigger?.name : undefined;
    enabled.value = trigger?.enabled ?? true;
    type.value = trigger?.type ?? "description";
    content.value = trigger?.data ?? "";
    threshold.value = String(trigger?.threshold ?? 0.5);
    actions.value = trigger?.actions ?? [];
    search.value = "";
    submitted.value = false;
  },
  // a link can open the page with the dialog
  { immediate: true },
);
// text and a picture have nothing in common
watch(type, (value) => {
  const { trigger } = props;
  content.value = trigger?.type === value ? trigger.data : "";
});

// --- pictures to choose from -----------------------------------------------
const LIMIT = 100;
const { data: events } = useQuery<
  { id: string; label: string; sub_label?: string | null }[]
>(
  () =>
    open.value && type.value === "thumbnail"
      ? `events?camera=${props.camera}&limit=${LIMIT}`
      : null,
  { revalidateOnFocus: false },
);
const pictures = computed(() => {
  const text = search.value.trim().toLowerCase();
  return (events.value ?? []).filter((event) =>
    [event.label, event.sub_label].some((label) =>
      label?.toLowerCase().includes(text),
    ),
  );
});
const thumbnail = (event: string) =>
  `${baseUrl}api/events/${event}/thumbnail.webp`;
/** kept by Frigate even when the object itself has expired */
const savedPicture = computed(() =>
  isSaved.value && content.value === props.trigger?.data
    ? `${baseUrl}clips/triggers/${props.camera}/${content.value}.webp`
    : thumbnail(content.value),
);
function useThumbnail(event: Event) {
  const image = event.target as HTMLImageElement;
  const fallback = thumbnail(content.value);
  if (!image.src.endsWith(fallback)) image.src = fallback;
}

// --- checks ----------------------------------------------------------------
const problems = computed(() => {
  const others = props.existing.filter(
    (item) => !isSaved.value || item.name !== props.trigger?.name,
  );
  const name = friendlyName.value.trim();
  const error = `${FORM}.name.error`;
  const number = Number(threshold.value);
  return {
    name:
      name.length < 2
        ? t(`${error}.minLength`)
        : others.some((item) => item.friendly_name === name)
          ? t(`${error}.alreadyExists`)
          : undefined,
    id:
      id.value.length < 2
        ? t(`${error}.minLength`)
        : !/^[a-zA-Z0-9_-]+$/.test(id.value)
          ? t(`${error}.invalidCharacters`)
          : others.some((item) => item.name === id.value)
            ? t(`${error}.alreadyExists`)
            : undefined,
    content: content.value.trim()
      ? undefined
      : t(`${FORM}.content.error.required`),
    threshold:
      threshold.value.trim() === "" || !(number >= 0)
        ? t(`${FORM}.threshold.error.min`)
        : number > 1
          ? t(`${FORM}.threshold.error.max`)
          : undefined,
  };
});
const shownProblems = computed(() =>
  submitted.value ? problems.value : undefined,
);

const availableActions = computed<TriggerAction[]>(() => [
  ...(props.canNotify || actions.value.includes("notification")
    ? ["notification" as const]
    : []),
  "sub_label",
  "attribute",
]);
const toggle = (action: TriggerAction, on: boolean) => {
  const rest = actions.value.filter((item) => item !== action);
  actions.value = on ? [...rest, action] : rest;
};

function submit() {
  submitted.value = true;
  if (Object.values(problems.value).some(Boolean)) return;
  emit("save", {
    enabled: enabled.value,
    name: id.value,
    type: type.value,
    data: content.value.trim(),
    threshold: Number(threshold.value),
    actions: actions.value,
    friendly_name: friendlyName.value.trim(),
  });
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    persistent
    width="40rem"
    :title="
      t(
        isSaved
          ? 'triggers.dialog.editTrigger.title'
          : 'triggers.dialog.createTrigger.title',
      )
    "
  >
    <form :id="formId" class="trigger-dialog" @submit.prevent="submit">
      <p>
        {{
          t(
            isSaved
              ? "triggers.dialog.editTrigger.desc"
              : "triggers.dialog.createTrigger.desc",
            { camera: cameraLabel },
          )
        }}
      </p>
      <TextField
        v-model="friendlyName"
        :label="t(`${FORM}.name.title`)"
        :hint="t(`${FORM}.name.description`)"
        :placeholder="t(`${FORM}.name.placeholder`)"
        :error="shownProblems?.name"
      />
      <TextField
        v-model="id"
        :label="t('common:label.ID')"
        :error="shownProblems?.id"
      />
      <div>
        <ToggleSwitch v-model="enabled" :label="t('common:button.enabled')" />
        <p>{{ t(`${FORM}.enabled.description`) }}</p>
      </div>
      <SelectField
        v-model="type"
        :label="t(`${FORM}.type.title`)"
        :hint="
          t(
            `${FORM}.type.${type === 'thumbnail' ? 'thumbnail' : 'description'}`,
          )
        "
        :options="[
          { value: 'description', label: t('triggers.type.description') },
          { value: 'thumbnail', label: t('triggers.type.thumbnail') },
        ]"
      />

      <label v-if="type === 'description'" class="trigger-dialog__text">
        <span>{{ t(`${FORM}.content.title`) }}</span>
        <textarea
          v-model="content"
          class="control"
          rows="3"
          :placeholder="t(`${FORM}.content.textPlaceholder`)"
        />
        <small>{{ t(`${FORM}.content.textDesc`) }}</small>
      </label>
      <fieldset v-else>
        <legend>{{ t(`${FORM}.content.title`) }}</legend>
        <p>{{ t(`${FORM}.content.imageDesc`) }}</p>
        <img
          v-if="content"
          :key="content"
          class="trigger-dialog__chosen"
          :src="savedPicture"
          :alt="t('components/dialog:imagePicker.unknownLabel')"
          @error="useThumbnail"
        />
        <input
          v-model="search"
          class="control"
          type="search"
          :aria-label="t('components/dialog:imagePicker.search.placeholder')"
          :placeholder="t('components/dialog:imagePicker.search.placeholder')"
          @keydown.enter.prevent
        />
        <p v-if="events && pictures.length === 0">
          {{ t("components/dialog:imagePicker.noImages") }}
        </p>
        <div class="trigger-dialog__pictures">
          <button
            v-for="event in pictures"
            :key="event.id"
            type="button"
            :aria-label="event.sub_label || event.label"
            :aria-pressed="content === event.id"
            @click="content = event.id"
          >
            <img :src="thumbnail(event.id)" alt="" loading="lazy" />
          </button>
        </div>
      </fieldset>
      <p v-if="shownProblems?.content" role="alert">
        {{ shownProblems.content }}
      </p>

      <TextField
        v-model="threshold"
        inputmode="decimal"
        :label="t(`${FORM}.threshold.title`)"
        :hint="t(`${FORM}.threshold.desc`)"
        :error="shownProblems?.threshold"
      />
      <fieldset>
        <legend>{{ t(`${FORM}.actions.title`) }}</legend>
        <ToggleSwitch
          v-for="action in availableActions"
          :key="action"
          :label="t(`triggers.actions.${action}`)"
          :model-value="actions.includes(action)"
          @update:model-value="toggle(action, $event)"
        />
        <p>{{ t(`${FORM}.actions.desc`) }}</p>
      </fieldset>
    </form>
    <template #actions>
      <AppButton :disabled="saving" @click="open = false">{{
        t("common:button.cancel")
      }}</AppButton>
      <AppButton
        type="submit"
        variant="primary"
        :form="formId"
        :disabled="saving"
        >{{
          t(saving ? "common:button.saving" : "common:button.save")
        }}</AppButton
      >
    </template>
  </AppDialog>
</template>

<style scoped>
.trigger-dialog {
  display: grid;
  gap: 16px;

  p,
  small {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }

  p[role="alert"] {
    color: var(--danger);
  }

  fieldset {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend,
  .trigger-dialog__text span {
    padding: 0;
    font-size: var(--text-md);
    font-weight: 500;
  }
}

.trigger-dialog__text {
  display: grid;
  gap: 6px;
}

.trigger-dialog__chosen {
  block-size: 120px;
  border-radius: var(--radius-sm);
}

.trigger-dialog__pictures {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 6px;
  overflow-y: auto;
  max-block-size: 280px;

  button {
    overflow: hidden;
    aspect-ratio: 1;
    border: 2px solid transparent;
    border-radius: var(--radius-sm);
    background: var(--bg-deep);

    &[aria-pressed="true"] {
      border-color: var(--accent);
    }
  }

  img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }
}
</style>
