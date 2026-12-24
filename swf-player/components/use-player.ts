import { useCallback, useEffect, useRef, useState } from "react";
import type { LibraryFile } from "@/lib/library.ts";
import { loadRuffle, ruffleOptions, type RuffleApi } from "@/lib/ruffle.ts";
import type { SwfInfo } from "@/lib/swf.ts";

export type Movie = { file: LibraryFile; bytes: Uint8Array; info: SwfInfo };
export type PlayerStatus = "stopped" | "starting" | "playing" | "paused" | "failed";
export type Player = ReturnType<typeof usePlayer>;

/** Runs one movie at a time in Ruffle, inside the element that `mount` is attached to. */
export function usePlayer() {
  const [status, setStatus] = useState<PlayerStatus>("stopped");
  const [volume, setVolume] = useState(70);
  const [muted, setMuted] = useState(false);
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<RuffleApi | null>(null);
  /** Goes up on every start and stop, so a slow start can tell it was replaced. */
  const turn = useRef(0);
  const level = muted ? 0 : volume / 100;
  const levelRef = useRef(level);

  useEffect(() => {
    levelRef.current = level;
    if (api.current) api.current.volume = level;
  }, [level]);

  const focus = () => (mount.current?.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });

  const stop = useCallback(() => {
    turn.current++;
    api.current = null;
    mount.current?.replaceChildren(); // removing the element also stops its sound
    setStatus("stopped");
  }, []);

  /** Starts a movie from the beginning. Throws if it can't be played. */
  const start = useCallback(
    async ({ bytes, file }: Movie) => {
      stop();
      const mine = turn.current;
      setStatus("starting");
      try {
        await loadRuffle();
        if (mine !== turn.current) return;
        const element = window.RufflePlayer?.newest()?.createPlayer();
        if (!element || !mount.current) throw new Error("The Flash emulator could not start in this browser.");
        element.tabIndex = 0;
        mount.current.append(element);
        const ruffle = element.ruffle(1);
        api.current = ruffle;
        await ruffle.load(ruffleOptions(bytes, file.name));
        if (mine !== turn.current) return;
        ruffle.volume = levelRef.current;
        setStatus("playing");
        focus();
      } catch (error) {
        if (mine !== turn.current) return;
        stop();
        setStatus("failed");
        throw error;
      }
    },
    [stop],
  );

  function togglePause() {
    if (status === "playing") {
      api.current?.suspend();
      setStatus("paused");
    } else if (status === "paused") {
      api.current?.resume();
      setStatus("playing");
      focus();
    }
  }

  return {
    mount,
    status,
    start,
    stop,
    togglePause,
    fullscreen: () => api.current?.requestFullscreen(),
    volume: muted ? 0 : volume,
    muted,
    toggleMute: () => setMuted(!muted),
    changeVolume: (value: number) => {
      setMuted(false);
      setVolume(value);
    },
  };
}
