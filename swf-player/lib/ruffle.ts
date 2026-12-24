import { keepSavesInMemory } from "./memory-storage.ts";

/** The parts of Ruffle's player API this app uses. */
export type RuffleApi = {
  load(options: Record<string, unknown>): Promise<void>;
  suspend(): void;
  resume(): void;
  volume: number;
  requestFullscreen(): void;
};
export type RuffleElement = HTMLElement & { ruffle(version: 1): RuffleApi };
type RuffleGlobal = { newest(): { createPlayer(): RuffleElement } | null };

declare global {
  interface Window {
    RufflePlayer?: RuffleGlobal & { config?: Record<string, unknown> };
  }
}

let loading: Promise<void> | null = null;

/** Loads the emulator the first time it is needed. */
export function loadRuffle(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    keepSavesInMemory(); // must happen before Ruffle runs
    const script = document.createElement("script");
    script.src = "/ruffle/ruffle.js";
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null; // allow another try
      script.remove();
      reject(new Error("The Flash emulator did not load. Run “npm run assets”, then reload this page."));
    };
    document.head.append(script);
  });
  return loading;
}

const NEOPETS = String.raw`^https?:\/\/(?:[\w-]+\.)*neopets\.com\/`;

export function ruffleOptions(bytes: Uint8Array, name: string) {
  return {
    data: bytes,
    swfFileName: name,
    autoplay: "on",
    unmuteOverlay: "hidden",
    splashScreen: false,
    letterbox: "on",
    scale: "showAll",
    allowScriptAccess: false, // movies must not run code on this page
    openUrlMode: "confirm",
    logLevel: "warn",
    // Neopets games wait for these two files, which browsers can't load any more.
    urlRewriteRules: [
      [new RegExp(`${NEOPETS}.*\\/bios\\.swf.*$`, "i"), `${location.origin}/compat/bios.swf`],
      [new RegExp(`${NEOPETS}.*\\/include_movie\\.swf.*$`, "i"), `${location.origin}/compat/include_movie.swf`],
    ],
  };
}

export const needsNeopetsHelpers = (links: string[]) =>
  links.some((link) => /neopets\.com/i.test(link) && /include_movie|flash_bios/i.test(link));
