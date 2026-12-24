export const titleOf = (file: { name: string; title?: string }) => file.title ?? titleFromName(file.name);

/** The file name for a title the visitor typed, without characters that computers refuse in names. */
export const fileNameFor = (title: string) =>
  `${title.replace(/\.swf$/i, "").replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "") || "movie"}.swf`;

/** A readable title from a file name: "chia-bomber.swf" becomes "Chia Bomber". */
export function titleFromName(name: string): string {
  const words = name.replace(/\.swf$/i, "").split(/[\s_-]+/).filter(Boolean);
  return words.map((word) => word[0].toUpperCase() + word.slice(1)).join(" ") || name;
}
