<script setup lang="ts">
/** Zones and masks of a camera, drawn on its picture. */
import { computed, shallowRef, watch } from "vue";
import { Plus } from "@lucide/vue";
import { useRoute, useRouter } from "vue-router";
import { sendWs, wsTopicValue } from "@/api/ws";
import { useSettings } from "@/composables/useSettings";
import { useT } from "@/composables/useT";
import { plainText } from "@/settings/plainText";
import {
  deleteShapeRequest,
  footprintPoints,
  isSameShape,
  listShapes,
  SHAPE_TYPES,
  shapeTopic,
  type Point,
  type Shape,
  type ShapeRequest,
  type ShapeType,
} from "@/settings/shapes";
import IconButton from "@/components/ui/IconButton.vue";
import ConfirmDialog from "../ConfirmDialog.vue";
import DocsLink from "../DocsLink.vue";
import ShapeCanvas from "../masks/ShapeCanvas.vue";
import ShapeEditor from "../masks/ShapeEditor.vue";
import ShapeItem from "../masks/ShapeItem.vue";
import PagePanel from "../PagePanel.vue";

const { t } = useT(["views/settings", "common"]);
const settings = useSettings();
const route = useRoute();
const router = useRouter();

const TEXT = {
  zone: { key: "masksAndZones.zones", docs: "/configuration/zones" },
  motion_mask: {
    key: "masksAndZones.motionMasks",
    docs: "/configuration/masks#motion-masks",
  },
  object_mask: {
    key: "masksAndZones.objectMasks",
    docs: "/configuration/masks#object-filter-masks",
  },
};
const COLORS = {
  zone: "var(--accent)",
  motion_mask: "var(--shape-motion-mask)",
  object_mask: "var(--shape-object-mask)",
};

const camera = computed(() => settings.cameraConfig);
const profile = computed(() => settings.profile);
const shapes = computed(() =>
  camera.value ? listShapes(camera.value, profile.value) : [],
);
const aspectRatio = computed(() => {
  const detect = camera.value?.detect;
  return detect ? `${detect.width} / ${detect.height}` : "16 / 9";
});

// --- what is on right now --------------------------------------------------
function isOn(shape: Shape) {
  const topic = `${shapeTopic(settings.camera ?? "", shape)}/state`;
  const state = profile.value ? undefined : wsTopicValue<string>(topic);
  return state ? state === "ON" : shape.enabled;
}

// --- editing ---------------------------------------------------------------
const edited = shallowRef<Shape>();
const highlighted = shallowRef<Shape>();
const points = shallowRef<Point[]>([]);
const closed = shallowRef(false);
const snap = shallowRef(false);
const showSides = shallowRef(false);
const activeSide = shallowRef<number>();

function edit(shape: Shape) {
  points.value = shape.points;
  closed.value = shape.points.length >= 3;
  showSides.value = false;
  highlighted.value = undefined;
  edited.value = shape;
}
const add = (type: ShapeType, outline: Point[] = []) =>
  edit({
    type,
    name: "",
    enabled: true,
    enabledInConfig: true,
    objects: [],
    points: outline,
    color: COLORS[type],
    source: "base",
  });
const stop = () => (edited.value = undefined);
watch([() => settings.camera, profile], stop);
const background = computed(() => {
  const current = edited.value;
  return current
    ? shapes.value.filter((shape) => !isSameShape(shape, current))
    : shapes.value;
});

async function save(
  request: ShapeRequest,
  done: { message: string; renamed: boolean; enabled: boolean },
) {
  const shape = edited.value;
  const name = settings.camera;
  if (!shape || !(await settings.apply(request, done.message))) return;
  // the running state is kept apart from the file
  if (!profile.value && !done.renamed) {
    sendWs(`${shapeTopic(name ?? "", shape)}/set`, done.enabled ? "ON" : "OFF");
  }
  stop();
}

// --- deleting --------------------------------------------------------------
const doomed = shallowRef<Shape>();
const deleting = shallowRef(false);
const reverts = computed(() => doomed.value?.source === "override");
const DRAWING = "masksAndZones.form.polygonDrawing";
async function remove() {
  if (!doomed.value || !camera.value) return;
  const { name, friendlyName } = doomed.value;
  await settings.apply(
    deleteShapeRequest(camera.value, doomed.value, profile.value),
    t(`${DRAWING}.delete.success`, { name: friendlyName ?? name }),
  );
  deleting.value = false;
}

// Explore links here with the box of an object that should be ignored
watch(
  () => [route.query.object_mask, camera.value] as const,
  ([box, ready]) => {
    if (typeof box !== "string" || !ready) return;
    const outline = footprintPoints(box);
    if (outline) add("object_mask", outline);
    const { object_mask: _, ...query } = route.query;
    void router.replace({ query });
  },
  { immediate: true },
);
</script>

<template>
  <PagePanel :title="t('menu.masksAndZones')">
    <div v-if="camera" class="masks-page">
      <ShapeCanvas
        :key="camera.name"
        v-model:points="points"
        v-model:closed="closed"
        class="masks-page__canvas"
        :camera="camera.name"
        :aspect-ratio="aspectRatio"
        :shapes="background"
        :is-off="(shape) => !isOn(shape)"
        :highlighted="highlighted"
        :edit-color="edited?.color"
        :snap="snap"
        :show-sides="showSides"
        :active-side="activeSide"
      />
      <ShapeEditor
        v-if="edited"
        :key="`${edited.type}/${edited.name}`"
        v-model:points="points"
        v-model:closed="closed"
        v-model:snap="snap"
        v-model:show-sides="showSides"
        v-model:active-side="activeSide"
        :camera="camera"
        :shape="edited"
        :shapes="shapes"
        :profile="profile"
        @save="save"
        @cancel="stop"
      />
      <div v-else class="masks-page__lists">
        <section v-for="type in SHAPE_TYPES" :key="type">
          <header>
            <h3>{{ t(`${TEXT[type].key}.label`) }}</h3>
            <IconButton
              :label="
                t(
                  profile
                    ? 'masksAndZones.addDisabledProfile'
                    : `${TEXT[type].key}.add`,
                )
              "
              :disabled="!!profile || settings.saving"
              @click="add(type)"
              ><Plus
            /></IconButton>
          </header>
          <p>{{ t(`${TEXT[type].key}.desc.title`) }}</p>
          <DocsLink :path="TEXT[type].docs" />
          <ul>
            <template v-for="shape in shapes">
              <ShapeItem
                v-if="shape.type === type"
                :key="`${shape.objects[0]}/${shape.name}`"
                :shape="shape"
                :camera="camera.name"
                :on="isOn(shape)"
                :profile="profile"
                :disabled="settings.saving"
                @edit="edit(shape)"
                @remove="((doomed = shape), (deleting = true))"
                @highlight="highlighted = $event ? shape : undefined"
              />
            </template>
          </ul>
        </section>
      </div>
    </div>
    <ConfirmDialog
      v-model:open="deleting"
      :title="t(`${DRAWING}.${reverts ? 'revertOverride' : 'delete'}.title`)"
      :text="
        doomed
          ? plainText(
              t(`${DRAWING}.${reverts ? 'revertOverride' : 'delete'}.desc`, {
                type: t(`${DRAWING}.type.${doomed.type}`),
                name: doomed.friendlyName ?? doomed.name,
              }),
            )
          : ''
      "
      :confirm-label="
        reverts
          ? t(`${DRAWING}.revertOverride.title`)
          : t('common:button.delete')
      "
      :busy="settings.saving"
      @confirm="remove"
    />
  </PagePanel>
</template>

<style scoped>
.masks-page {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 3fr);
  gap: 28px;
  align-items: start;

  @container page-panel (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.masks-page__canvas {
  position: sticky;
  inset-block-start: 8px;

  /* above the form that scrolls below it */
  z-index: 1;
}

.masks-page__lists {
  display: grid;
  gap: 24px;

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h3 {
    font-size: var(--text-base);
    font-weight: 600;
  }

  p {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-tertiary);
  }

  ul {
    margin-block-start: 8px;
  }
}
</style>
