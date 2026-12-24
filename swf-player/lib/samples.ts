import type { LibraryFile } from "./library.ts";

export const sampleFrom = (name: string): LibraryFile => ({ id: `sample-${name}`, name, source: "sample" });

export async function readSample(file: LibraryFile): Promise<Uint8Array> {
  const response = await fetch(`/games/${encodeURIComponent(file.name)}`);
  if (!response.ok) throw new Error(`The sample ${file.name} is missing. Open or download a SWF instead.`);
  return new Uint8Array(await response.arrayBuffer());
}
