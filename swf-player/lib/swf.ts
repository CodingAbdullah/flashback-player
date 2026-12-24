/** Reads the facts about a SWF file that are worth showing, without running it. */

export type SwfInfo = {
  version: number;
  compression: "None" | "Zlib" | "LZMA";
  fileSize: number;
  unpackedSize: number;
  /** Null when the body could not be unpacked (LZMA). */
  body: null | {
    width: number;
    height: number;
    frameRate: number;
    frameCount: number;
    background: string | null;
    actionScript3: boolean;
    contents: { name: string; count: number }[];
    links: string[];
    truncated: boolean;
  };
};

export class SwfError extends Error {}

const CONTENT_TAGS: Record<string, number[]> = {
  Shapes: [2, 22, 32, 83],
  "Movie clips": [39],
  Buttons: [7, 34],
  Images: [6, 20, 21, 35, 36, 90],
  Sounds: [14],
  Fonts: [10, 48, 75, 91],
  "Text fields": [11, 33, 37],
  Morphs: [46, 84],
  Videos: [60],
};
/** Guards against a small file that unpacks to something enormous. */
const MAX_UNPACKED = 256 * 1024 * 1024;

export function isSwf(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    (bytes[0] === 0x46 || bytes[0] === 0x43 || bytes[0] === 0x5a) &&
    bytes[1] === 0x57 &&
    bytes[2] === 0x53
  );
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      if (size > MAX_UNPACKED) {
        await reader.cancel();
        throw new SwfError("This file unpacks to more than 256 MB, so it was not opened.");
      }
    }
  } catch (error) {
    if (error instanceof SwfError) throw error;
    // Damaged tail: show what did unpack. Nothing at all means it's unusable.
    if (size === 0) throw new SwfError("This SWF is damaged: its contents could not be unpacked.");
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

export async function readSwf(bytes: Uint8Array): Promise<SwfInfo> {
  if (!isSwf(bytes)) throw new SwfError("This is not a SWF file.");
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const compression = bytes[0] === 0x46 ? "None" : bytes[0] === 0x43 ? "Zlib" : "LZMA";
  const info: SwfInfo = {
    version: bytes[3],
    compression,
    fileSize: bytes.length,
    unpackedSize: header.getUint32(4, true),
    body: null,
  };
  if (compression === "LZMA") return info; // browsers have no LZMA decoder; Ruffle still plays it
  const body = compression === "Zlib" ? await inflate(bytes.subarray(8)) : bytes.subarray(8);
  info.body = readBody(body);
  return info;
}

function readBody(data: Uint8Array): NonNullable<SwfInfo["body"]> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 6) throw new SwfError("This SWF is damaged: its header is cut short.");

  // Stage rectangle: 5 bits of field width, then four signed fields in twips.
  let bit = 0;
  const bits = (count: number) => {
    let value = 0;
    for (let i = 0; i < count; i++, bit++) value = value * 2 + (((data[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1);
    return value;
  };
  const fieldSize = bits(5);
  const signed = () => {
    const value = bits(fieldSize);
    return fieldSize > 0 && value >= 2 ** (fieldSize - 1) ? value - 2 ** fieldSize : value;
  };
  const [xMin, xMax, yMin, yMax] = [signed(), signed(), signed(), signed()];
  let at = Math.ceil(bit / 8);
  if (at + 4 > data.length) throw new SwfError("This SWF is damaged: its header is cut short.");
  const frameRate = view.getUint16(at, true) / 256;
  const frameCount = view.getUint16(at + 2, true);
  at += 4;

  const counts = new Map<number, number>();
  let background: string | null = null;
  let actionScript3 = false;
  let ended = false;

  while (at + 2 <= data.length) {
    const head = view.getUint16(at, true);
    at += 2;
    const code = head >> 6;
    let length = head & 63;
    if (length === 63) {
      if (at + 4 > data.length) break;
      length = view.getUint32(at, true);
      at += 4;
    }
    if (code === 0) {
      ended = true;
      break;
    }
    if (at + length > data.length) break;
    counts.set(code, (counts.get(code) ?? 0) + 1);
    if (code === 9 && length >= 3) {
      background = "#" + [...data.subarray(at, at + 3)].map((c) => c.toString(16).padStart(2, "0")).join("");
    } else if (code === 69 && length >= 1) actionScript3 = (data[at] & 8) !== 0;
    at += length;
  }

  const contents = Object.entries(CONTENT_TAGS)
    .map(([name, codes]) => ({ name, count: codes.reduce((sum, code) => sum + (counts.get(code) ?? 0), 0) }))
    .filter((entry) => entry.count > 0);

  return {
    width: (xMax - xMin) / 20,
    height: (yMax - yMin) / 20,
    frameRate,
    frameCount,
    background,
    actionScript3,
    contents,
    links: findLinks(data),
    truncated: !ended,
  };
}

/** Web addresses written in the file, usually things it tries to load. */
function findLinks(data: Uint8Array): string[] {
  const text = new TextDecoder("latin1").decode(data);
  const found = new Set<string>();
  for (const [url] of text.matchAll(/https?:\/\/[\w.-]+\.[a-z]{2,}(?:[/?#][\w\-./?%&=+#:~,;@!]*)?/gi)) {
    if (!/adobe\.com|macromedia\.com|w3\.org|purl\.org/.test(url)) found.add(url);
    if (found.size >= 20) break;
  }
  return [...found];
}
