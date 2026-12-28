<script setup lang="ts">
/**
 * Camera picture with the outlines of its zones and masks. The outline being
 * edited has a handle for every point: drag it or use the arrow keys, right
 * click or Delete removes it. A click on a side of a closed outline adds one.
 */
import { computed, shallowRef, useTemplateRef } from "vue";
import { baseUrl } from "@/api/baseUrl";
import { useT } from "@/composables/useT";
import {
  insertPoint,
  movePoint,
  snapToShapes,
  translatePoints,
  type Point,
  type Shape,
} from "@/settings/shapes";

const props = defineProps<{
  camera: string;
  aspectRatio: string;
  shapes: Shape[];
  /** shapes that are off are drawn faintly */
  isOff: (shape: Shape) => boolean;
  highlighted?: Shape;
  /** color of the outline being edited; without it nothing can be changed */
  editColor?: string;
  snap?: boolean;
  /** names the four sides, for speed estimation */
  showSides?: boolean;
  activeSide?: number;
}>();
const points = defineModel<Point[]>("points", { default: () => [] });
const closed = defineModel<boolean>("closed", { default: false });
const { t } = useT(["views/app"]);

const version = Date.now();
const canvas = useTemplateRef<HTMLElement>("canvas");
const editing = computed(() => props.editColor !== undefined);
const MIN_POINTS = 3;
const SIDES = ["A", "B", "C", "D"];

const pathOf = (outline: { x: number; y: number }[]) =>
  outline.map(({ x, y }) => `${x},${y}`).join(" ");
const sides = computed(() =>
  points.value.map((start, index) => {
    const end = points.value[(index + 1) % points.value.length];
    return {
      start,
      end,
      middle: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    };
  }),
);

function positionOf(event: MouseEvent, snap = props.snap) {
  const { left, top, width, height } = canvas.value!.getBoundingClientRect();
  const at = {
    x: (event.clientX - left) / width,
    y: (event.clientY - top) / height,
  };
  if (!snap) return at;
  return snapToShapes(
    at,
    props.shapes.map((shape) => shape.points),
    { width, height },
  );
}

/** A click on the picture adds the next corner of an open outline. */
function draw(event: PointerEvent) {
  if (!editing.value || closed.value || event.button !== 0) return;
  points.value = insertPoint(points.value, positionOf(event));
}
function split(event: PointerEvent, index: number) {
  if (event.button !== 0) return;
  points.value = insertPoint(points.value, positionOf(event), index + 1);
}
function removePoint(index: number) {
  points.value = points.value.toSpliced(index, 1);
  if (points.value.length < MIN_POINTS) closed.value = false;
}

// --- dragging --------------------------------------------------------------
const dragged = shallowRef<number>();
const capture = (event: PointerEvent) =>
  (event.currentTarget as Element).setPointerCapture(event.pointerId);

function grab(event: PointerEvent, index: number) {
  if (event.button !== 0) return;
  if (index === 0 && !closed.value && points.value.length >= MIN_POINTS) {
    closed.value = true;
    return;
  }
  capture(event);
  dragged.value = index;
}
function drag(event: PointerEvent) {
  if (dragged.value === undefined) return;
  points.value = movePoint(points.value, dragged.value, positionOf(event));
}

let from: { x: number; y: number; points: Point[] } | undefined;
function grabAll(event: PointerEvent) {
  if (event.button !== 0 || !closed.value) return;
  capture(event);
  from = { ...positionOf(event, false), points: points.value };
}
function dragAll(event: PointerEvent) {
  if (!from) return;
  const at = positionOf(event, false);
  points.value = translatePoints(from.points, at.x - from.x, at.y - from.y);
}

const STEP = 0.005;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};
function onKeydown(event: KeyboardEvent, index: number) {
  const move = ARROWS[event.key];
  if (move) {
    const { x, y } = points.value[index];
    points.value = movePoint(points.value, index, {
      x: x + move[0],
      y: y + move[1],
    });
  } else if (event.key === "Delete" || event.key === "Backspace") {
    removePoint(index);
  } else return;
  event.preventDefault();
}
</script>

<template>
  <div
    ref="canvas"
    class="shape-canvas"
    :class="{ 'is-drawing': editing && !closed }"
    :style="{ aspectRatio, '--edit': editColor }"
    @pointerdown="draw"
  >
    <img
      :src="`${baseUrl}api/${camera}/latest.webp?cache=${version}`"
      alt=""
      draggable="false"
    />
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      <polygon
        v-for="shape in shapes"
        :key="`${shape.type}/${shape.objects[0]}/${shape.name}`"
        class="shape-canvas__shape"
        :class="{
          'is-off': isOff(shape),
          'is-highlighted': shape === highlighted,
        }"
        :style="{ '--shape': shape.color }"
        :points="pathOf(shape.points)"
      />
      <template v-if="editing">
        <component
          :is="closed ? 'polygon' : 'polyline'"
          class="shape-canvas__edited"
          :class="{ 'is-closed': closed }"
          :points="pathOf(points)"
          @pointerdown="grabAll"
          @pointermove="dragAll"
          @pointerup="from = undefined"
          @pointercancel="from = undefined"
        />
        <template v-if="closed">
          <line
            v-for="(side, index) in sides"
            :key="side.start.id"
            class="shape-canvas__side"
            :class="{ 'is-active': activeSide === index }"
            :x1="side.start.x"
            :y1="side.start.y"
            :x2="side.end.x"
            :y2="side.end.y"
            @pointerdown.stop="split($event, index)"
          />
        </template>
      </template>
    </svg>
    <template v-if="editing">
      <template v-if="showSides && points.length === SIDES.length">
        <span
          v-for="(side, index) in sides"
          :key="side.start.id"
          class="shape-canvas__name"
          :style="{
            left: `${side.middle.x * 100}%`,
            top: `${side.middle.y * 100}%`,
          }"
          >{{ SIDES[index] }}</span
        >
      </template>
      <button
        v-for="(point, index) in points"
        :key="point.id"
        type="button"
        class="shape-canvas__point"
        :class="{
          'is-start': index === 0 && !closed && points.length >= MIN_POINTS,
        }"
        :style="{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }"
        :aria-label="t('settings.shapePoint', { number: index + 1 })"
        @pointerdown.stop="grab($event, index)"
        @pointermove="drag"
        @pointerup="dragged = undefined"
        @pointercancel="dragged = undefined"
        @contextmenu.prevent="removePoint(index)"
        @keydown="onKeydown($event, index)"
      />
    </template>
  </div>
</template>

<style scoped>
.shape-canvas {
  position: relative;
  inline-size: 100%;
  border-radius: var(--radius-sm);
  background: var(--bg-deep);
  user-select: none;

  &.is-drawing {
    cursor: crosshair;
    touch-action: none;
  }

  img,
  svg {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    border-radius: inherit;
  }

  svg {
    overflow: visible;
  }

  :is(polygon, polyline, line) {
    vector-effect: non-scaling-stroke;
    stroke-width: 2;
    pointer-events: none;
  }
}

.shape-canvas__shape {
  fill: color-mix(in srgb, var(--shape) 28%, transparent);
  stroke: var(--shape);
  transition: fill 0.15s;

  &.is-off {
    opacity: 0.35;
    stroke-dasharray: 5 4;
  }

  &.is-highlighted {
    fill: color-mix(in srgb, var(--shape) 60%, transparent);
    opacity: 1;
  }
}

.shape-canvas__edited {
  fill: none;
  stroke: var(--edit);

  &.is-closed {
    fill: color-mix(in srgb, var(--edit) 40%, transparent);
    pointer-events: all !important;
    cursor: move;
    touch-action: none;
  }
}

.shape-canvas__side {
  stroke: transparent;
  stroke-width: 14 !important;
  pointer-events: stroke !important;
  cursor: copy;

  &.is-active {
    stroke: var(--accent);
    stroke-width: 5 !important;
  }
}

.shape-canvas__point {
  position: absolute;
  inline-size: 14px;
  block-size: 14px;
  border: 2px solid var(--text-on-media);
  border-radius: 50%;
  background: var(--edit);
  translate: -50% -50%;
  cursor: grab;
  touch-action: none;

  /* easier to hit with a finger */
  &::after {
    content: "";
    position: absolute;
    inset: -9px;
    border-radius: 50%;
  }

  &.is-start {
    scale: 1.4;
    cursor: pointer;
  }

  &:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
}

.shape-canvas__name {
  position: absolute;
  padding: 1px 6px;
  border-radius: 99px;
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--text-on-media);
  background: var(--bg-chip-on-media-strong);
  translate: -50% -50%;
  pointer-events: none;
}
</style>
