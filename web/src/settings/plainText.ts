/** Translations with <strong> or <br />, as text. */
export const plainText = (text: string) =>
  text
    .replace(/(<br\s*\/?>\s*)+/g, (breaks) =>
      breaks.split("<").length > 2 ? "\n\n" : "\n",
    )
    .replace(/<[^>]+>/g, "");
