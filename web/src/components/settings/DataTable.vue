<script setup lang="ts">
/** Bordered table whose last column holds the actions of a row. */
defineProps<{ columns: string[]; empty?: string; isEmpty?: boolean }>();
</script>

<template>
  <div class="data-table">
    <table>
      <thead>
        <tr>
          <th v-for="column in columns" :key="column" scope="col">
            {{ column }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="isEmpty">
          <td :colspan="columns.length">{{ empty }}</td>
        </tr>
        <slot v-else />
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.data-table {
  overflow-x: auto;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);
}

table {
  inline-size: 100%;
  border-collapse: collapse;
  font-size: var(--text-md);
}

th {
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--text-tertiary);
}

.data-table :deep(:is(th, td)) {
  padding: 10px 14px;
  text-align: start;
}

.data-table :deep(:is(th, td):last-child:not(:first-child)) {
  text-align: end;
}

.data-table :deep(tbody tr) {
  border-block-start: 1px solid var(--glass-border);
}
</style>
