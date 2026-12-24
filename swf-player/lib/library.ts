export type LibraryFile = {
  id: string;
  name: string;
  /** The visitor's own title. Without one, the title comes from the file name. */
  title?: string;
  source: "sample" | "file" | "web";
  /** Where it was downloaded from. */
  url?: string;
};

/** A file the visitor added. It lives only in the open page: nothing is stored, and a refresh clears it. */
export type Upload = LibraryFile & { bytes: Uint8Array };

export const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);

/** Earlier versions kept uploads in the browser. Clears whatever they left behind. */
export function clearOldStorage() {
  try {
    indexedDB.deleteDatabase("swf-player");
  } catch {} // storage is blocked, so there is nothing to clear
}
