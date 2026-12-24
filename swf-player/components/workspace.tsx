"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { downloadSwf, saveToDisk } from "@/lib/download.ts";
import { clearOldStorage, sameBytes, type LibraryFile, type Upload } from "@/lib/library.ts";
import { readSample } from "@/lib/samples.ts";
import { readSwf } from "@/lib/swf.ts";
import { fileNameFor, titleOf } from "@/lib/title.ts";
import { LibraryPanel } from "./library-panel.tsx";
import { Properties } from "./properties.tsx";
import { Stage } from "./stage.tsx";
import { usePlayer, type Movie } from "./use-player.ts";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function Workspace({ samples }: { samples: LibraryFile[] }) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [movie, setMovie] = useState<Movie | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const player = usePlayer();
  const { start, stop } = player;
  /** Goes up whenever a file is opened, so only the latest one reaches the stage. */
  const opening = useRef(0);
  const nextId = useRef(1);

  /** Runs an action, showing its error (or the warning it returns) above the stage. */
  const attempt = useCallback(async (action: () => Promise<string | null | void>) => {
    setProblem(null);
    try {
      const warning = await action();
      if (warning) setProblem(warning);
    } catch (error) {
      setProblem(message(error));
    }
  }, []);

  /** Puts a file on the stage, unless another one was opened meanwhile. Returns null in that case. */
  const show = useCallback(
    async (file: LibraryFile, read: () => Promise<Uint8Array>) => {
      const mine = ++opening.current;
      const bytes = await read();
      const opened: Movie = { file, bytes, info: await readSwf(bytes) };
      if (mine !== opening.current) return null;
      stop();
      setMovie(opened);
      return opened;
    },
    [stop],
  );

  /** Lists a visitor's file and puts it on the stage. Returns a warning, if there is one. */
  async function add(bytes: Uint8Array, details: Pick<Upload, "name" | "source" | "url">) {
    const info = await readSwf(bytes); // rejects anything that isn't a SWF
    const file: Upload = uploads.find((u) => sameBytes(u.bytes, bytes)) ?? { ...details, id: `upload-${nextId.current++}`, bytes };
    setUploads((all) => (all.some((u) => u.id === file.id || sameBytes(u.bytes, bytes)) ? all : [...all, file]));
    await show(file, async () => bytes);
    return info.body?.truncated ? `${file.name} ends early, so parts of it may be missing.` : null;
  }

  // Put the first sample on the stage on arrival.
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void attempt(async () => {
      clearOldStorage();
      const [first] = samples;
      if (first) await show(first, () => readSample(first));
    });
  }, [attempt, samples, show]);

  const play = () => attempt(async () => { if (movie) await start(movie); });

  const playFromLibrary = (file: LibraryFile) =>
    attempt(async () => {
      const opened = await show(file, async () => uploads.find((u) => u.id === file.id)?.bytes ?? readSample(file));
      if (opened) await start(opened);
    });

  const addFiles = (list: File[]) =>
    attempt(async () => {
      const problems: string[] = [];
      for (const file of list) {
        try {
          const warning = await add(new Uint8Array(await file.arrayBuffer()), { name: file.name, source: "file" });
          if (warning) problems.push(warning);
        } catch (error) {
          problems.push(`${file.name}: ${message(error)}`);
        }
      }
      return problems.join(" ");
    });

  async function download(event: React.FormEvent) {
    event.preventDefault();
    const wanted = address.trim();
    if (!wanted || downloading) return;
    setDownloading(true);
    await attempt(async () => {
      const { bytes, name, url } = await downloadSwf(wanted);
      const warning = await add(bytes, { name, source: "web", url });
      setAddress("");
      return warning;
    });
    setDownloading(false);
  }

  function rename(file: LibraryFile, title: string) {
    const names = { title, name: fileNameFor(title) };
    setUploads((all) => all.map((u) => (u.id === file.id ? { ...u, ...names } : u)));
    setMovie((now) => (now?.file.id === file.id ? { ...now, file: { ...now.file, ...names } } : now));
  }

  function remove(file: LibraryFile) {
    if (!window.confirm(`Remove ${titleOf(file)}? To play it again you will need to add the file again.`)) return;
    setProblem(null);
    setUploads((all) => all.filter((u) => u.id !== file.id));
    if (movie?.file.id === file.id) {
      opening.current++;
      stop();
      setMovie(null);
    }
  }

  return (
    <div
      className="workspace"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void addFiles([...e.dataTransfer.files]);
      }}
    >
      <header className="bar">
        <h1>Flashback Player</h1>
        <form className="fetch" onSubmit={download}>
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            aria-label="Web address of a SWF file"
            placeholder="Paste the web address of a SWF file"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <button type="submit" disabled={downloading || !address.trim()}>
            {downloading ? "Downloading…" : "Download"}
          </button>
        </form>
        <button type="button" onClick={() => picker.current?.click()}>Open file</button>
        <input
          ref={picker}
          type="file"
          accept=".swf,application/x-shockwave-flash"
          multiple
          hidden
          onChange={(e) => {
            const chosen = [...(e.currentTarget.files ?? [])];
            e.currentTarget.value = ""; // lets the same file be chosen again
            void addFiles(chosen);
          }}
        />
      </header>

      <LibraryPanel samples={samples} files={uploads} currentId={movie?.file.id} onPlay={playFromLibrary} onRename={rename} onRemove={remove} />

      <main className="pasteboard">
        {problem && (
          <div className="problem" role="alert">
            <span>{problem}</span>
            <button type="button" onClick={() => setProblem(null)}>Dismiss</button>
          </div>
        )}
        <Stage movie={movie} player={player} onPlay={play} onSave={() => movie && saveToDisk(movie.bytes, movie.file.name)} />
      </main>

      <Properties file={movie?.file} info={movie?.info ?? null} />
      {dragging && <div className="drop"><p>Drop to add to your library<small>Files are not uploaded or stored</small></p></div>}
    </div>
  );
}
