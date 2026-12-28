<script setup lang="ts" generic="T extends string | number">
/** Rows that can be put in order by dragging a handle or with arrow keys. */
import {
  computed,
  nextTick,
  onScopeDispose,
  shallowRef,
  useTemplateRef,
} from "vue";
import { GripVertical } from "@lucide/vue";
import { useT } from "@/composables/useT";

const props = defineProps<{
  items: T[];
  handleLabel: string;
  disabled?: boolean;
}>();
const emit = defineEmits<{ reorder: [items: T[]] }>();
const { t } = useT(["views/app"]);

const list = useTemplateRef<HTMLElement>("list");
const dragged = shallowRef<T>();
/** the order while dragging, saved on release */
const order = shallowRef<T[]>();
const shown = computed(() => order.value ?? props.items);

function moved(items: T[], from: number, to: number): T[] {
  return items.toSpliced(from, 1).toSpliced(to, 0, items[from]);
}

function onMove(event: PointerEvent) {
  if (!order.value || dragged.value === undefined) return;
  const from = (order.value as T[]).indexOf(dragged.value as T);
  const above = [...(list.value?.children ?? [])].filter((row, index) => {
    const { top, height } = row.getBoundingClientRect();
    return index !== from && top + height / 2 < event.clientY;
  });
  if (above.length !== from) {
    order.value = moved(order.value as T[], from, above.length);
  }
}

// on the window, since moving a row in the document ends a pointer capture
function stop() {
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", drop);
  window.removeEventListener("pointercancel", stop);
  dragged.value = undefined;
  order.value = undefined;
}
function drop() {
  const next = order.value as T[] | undefined;
  if (next?.some((item, index) => item !== props.items[index])) {
    emit("reorder", next);
  }
  stop();
}
function start(event: PointerEvent, item: T) {
  if (event.button !== 0) return;
  dragged.value = item;
  order.value = [...props.items];
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", drop);
  window.addEventListener("pointercancel", stop);
}
onScopeDispose(stop);

async function step(event: KeyboardEvent, index: number, by: -1 | 1) {
  const to = index + by;
  if (to < 0 || to >= props.items.length) return;
  const handle = event.currentTarget as HTMLElement;
  emit("reorder", moved(props.items, index, to));
  await nextTick();
  handle.focus();
}
</script>

<template>
  <ul ref="list" class="sortable-list">
    <li
      v-for="(item, index) in shown"
      :key="item"
      :class="{ 'is-dragged': item === dragged }"
    >
      <button
        type="button"
        class="sortable-list__handle"
        :disabled="disabled"
        :aria-label="handleLabel"
        :title="t('settings.moveHint')"
        @pointerdown="start($event, item)"
        @keydown.up.prevent="step($event, index, -1)"
        @keydown.down.prevent="step($event, index, 1)"
      >
        <GripVertical :size="16" />
      </button>
      <div class="sortable-list__content">
        <slot :item="item" :index="index" />
      </div>
    </li>
  </ul>
</template>

<style scoped>
.sortable-list {
  display: grid;
  gap: 8px;

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px 8px 4px;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-sm);
    background: var(--bg-base);

    &.is-dragged {
      border-color: var(--selected-border);
      background: var(--selected-surface);
    }
  }
}

.sortable-list__handle {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  inline-size: 28px;
  min-block-size: 36px;
  color: var(--text-tertiary);
  cursor: grab;
  touch-action: none;

  &:hover:not(:disabled) {
    color: var(--text-primary);
  }

  &:active:not(:disabled) {
    cursor: grabbing;
  }
}

.sortable-list__content {
  flex: 1;
  min-inline-size: 0;
}
</style>
