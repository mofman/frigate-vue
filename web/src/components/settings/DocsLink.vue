<script setup lang="ts">
/** "Read the documentation" link to a page of the docs site. */
import { ExternalLink } from "@lucide/vue";
import { i18next } from "@/i18n";
import { useT } from "@/composables/useT";

defineProps<{ path: string }>();
const { t } = useT(["common"]);
const host =
  i18next.language === "zh-CN" ? "docs.frigate-cn.video" : "docs.frigate.video";
</script>

<template>
  <a
    class="docs-link"
    :href="`https://${host}${path}`"
    target="_blank"
    rel="noopener noreferrer"
  >
    {{ t("readTheDocumentation") }}
    <ExternalLink :size="12" aria-hidden="true" />
  </a>
</template>

<style scoped>
.docs-link {
  display: flex;
  align-items: center;
  gap: 5px;
  inline-size: fit-content;
  font-size: var(--text-sm);
  color: var(--accent-text);

  &:hover {
    color: var(--accent-text-hover);
    text-decoration: underline;
  }
}
</style>
