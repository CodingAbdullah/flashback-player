import { useState } from "react";
import type { LibraryFile } from "@/lib/library.ts";
import { titleOf } from "@/lib/title.ts";

type Props = {
  samples: LibraryFile[];
  files: LibraryFile[];
  currentId?: string;
  onPlay: (file: LibraryFile) => void;
  onRename: (file: LibraryFile, title: string) => void;
  onRemove: (file: LibraryFile) => void;
};

export function LibraryPanel({ samples, files, currentId, onPlay, onRename, onRemove }: Props) {
  const [renaming, setRenaming] = useState<string | null>(null);
  /** The file whose rename button takes focus back after the keyboard closed its field. */
  const [returnTo, setReturnTo] = useState<string | null>(null);

  const entry = (file: LibraryFile) => {
    const title = titleOf(file);
    return (
      <li key={file.id} data-current={file.id === currentId || undefined}>
        {renaming === file.id ? (
          <RenameField
            title={title}
            onDone={(next, byKeyboard) => {
              setRenaming(null);
              setReturnTo(byKeyboard ? file.id : null);
              if (next && next !== title) onRename(file, next);
            }}
          />
        ) : (
          <>
            <button type="button" className="entry" onClick={() => onPlay(file)} title={`Play ${title}`}>
              <span className="name">{title}</span>
              <span className="note">{file.name}</span>
            </button>
            {file.source !== "sample" && (
              <>
                <button
                  type="button"
                  className="tool"
                  aria-label={`Rename ${title}`}
                  title="Rename"
                  autoFocus={returnTo === file.id}
                  onClick={() => setRenaming(file.id)}
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5l.8-3.2 7.8-7.8 2.4 2.4-7.8 7.8zM9.5 4.1l2.4 2.4" /></svg>
                </button>
                <button type="button" className="tool" aria-label={`Remove ${title}`} title="Remove" onClick={() => onRemove(file)}>
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
                </button>
              </>
            )}
          </>
        )}
      </li>
    );
  };

  return (
    <section className="library" aria-labelledby="library-title">
      <h2 id="library-title">Library</h2>
      {samples.length > 0 && (
        <>
          <h3>Sample SWF files</h3>
          <ul>{samples.map(entry)}</ul>
        </>
      )}
      <h3>Your files</h3>
      <ul>{files.map(entry)}</ul>
      <p className="hint">Drop SWF files anywhere on this page, or use Open file.</p>
      <p className="hint">
        Your files are safe to add: they are never uploaded or stored anywhere. Refreshing or closing this page clears
        them, so use Save SWF to computer to keep one.
      </p>
    </section>
  );
}

/** Enter or clicking away saves, Escape or an empty name cancels. */
function RenameField({ title, onDone }: { title: string; onDone: (next: string | null, byKeyboard: boolean) => void }) {
  const [value, setValue] = useState(title);
  return (
    <form
      className="rename"
      onSubmit={(e) => {
        e.preventDefault();
        onDone(value.trim(), true);
      }}
    >
      <input
        autoFocus
        value={value}
        maxLength={80}
        aria-label={`New name for ${title}`}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onDone(null, true)}
        onBlur={() => onDone(value.trim(), false)}
      />
    </form>
  );
}
