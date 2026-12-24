import type { CSSProperties } from "react";
import type { Movie, Player } from "./use-player.ts";

type Props = { movie: Movie | null; player: Player; onPlay: () => void; onSave: () => void };

/** The movie itself, whatever covers it while it isn't running, and the playback controls. */
export function Stage({ movie, player, onPlay, onSave }: Props) {
  const { status } = player;
  const running = status === "playing" || status === "paused";
  const body = movie?.info.body;
  const ratio = body && body.width > 0 && body.height > 0 ? body.width / body.height : 4 / 3;

  return (
    <>
      <div className="fit">
        <div className="stage" style={{ "--ratio": ratio, "--paper": body?.background ?? "#ffffff" } as CSSProperties}>
          <div ref={player.mount} className="mount" />
          {status !== "playing" && (
            <div className="cover" data-paused={status === "paused" || undefined}>
              {!movie ? (
                <p>Open a SWF file, or paste a web address above to download one.</p>
              ) : status === "starting" ? (
                <p role="status">Starting…</p>
              ) : status === "paused" ? (
                <BigButton onClick={player.togglePause}>Resume</BigButton>
              ) : (
                <BigButton onClick={onPlay}>{status === "failed" ? "Try again" : "Play"}</BigButton>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="controls">
        <button type="button" disabled={!running} onClick={player.togglePause}>
          {status === "paused" ? "Resume" : "Pause"}
        </button>
        <button type="button" disabled={!running} onClick={onPlay}>Restart</button>
        <button type="button" disabled={!running} onClick={player.fullscreen}>Full screen</button>
        <span className="sound">
          <button type="button" aria-pressed={player.muted} onClick={player.toggleMute}>Mute</button>
          <input
            type="range"
            min={0}
            max={100}
            value={player.volume}
            aria-label="Volume"
            onChange={(e) => player.changeVolume(Number(e.target.value))}
          />
        </span>
        <button type="button" className="save" disabled={!movie} onClick={onSave}>Save SWF to computer</button>
      </div>
    </>
  );
}

function BigButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" className="play" onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
      {children}
    </button>
  );
}
