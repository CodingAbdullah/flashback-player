import type { LibraryFile } from "@/lib/library.ts";
import { titleOf } from "@/lib/title.ts";
import type { SwfInfo } from "@/lib/swf.ts";
import { needsNeopetsHelpers } from "@/lib/ruffle.ts";
import { formatBytes } from "./format.ts";

const number = (n: number) => String(Math.round(n * 100) / 100);

export function Properties({ file, info }: { file?: LibraryFile; info: SwfInfo | null }) {
  const body = info?.body;
  return (
    <section className="properties" aria-labelledby="properties-title">
      <h2 id="properties-title">Properties</h2>
      {!info && <p className="hint">Details appear here when a file is open.</p>}
      {info && (
        <>
          <p className="title">{file && titleOf(file)}</p>
          <dl>
            <Row label="File name">{file?.name}</Row>
            <Row label="Made for">Flash Player {info.version}</Row>
            {body && <Row label="Script">ActionScript {body.actionScript3 ? "3" : info.version >= 7 ? "1 or 2" : "1"}</Row>}
            {body && <Row label="Stage">{number(body.width)} × {number(body.height)} px</Row>}
            {body && <Row label="Speed">{number(body.frameRate)} frames a second</Row>}
            {body && <Row label="Length">{body.frameCount} {body.frameCount === 1 ? "frame" : "frames"}</Row>}
            {body?.background && (
              <Row label="Background"><span className="swatch" style={{ background: body.background }} />{body.background}</Row>
            )}
            <Row label="File size">{formatBytes(info.fileSize)}</Row>
            {info.compression !== "None" && <Row label="Unpacked">{formatBytes(info.unpackedSize)}, {info.compression}</Row>}
          </dl>
          {!body && <p className="hint">This file uses LZMA compression, so only its header can be read here. It can still play.</p>}
          {body && body.contents.length > 0 && (
            <>
              <h3>What’s inside</h3>
              <dl>{body.contents.map((c) => <Row key={c.name} label={c.name}>{c.count}</Row>)}</dl>
            </>
          )}
          {file?.url && (<><h3>Downloaded from</h3><p className="link">{file.url}</p></>)}
          {body && body.links.length > 0 && (
            <>
              <h3>Web addresses it mentions</h3>
              <ul>{body.links.map((link) => <li key={link} className="link">{link}</li>)}</ul>
              {needsNeopetsHelpers(body.links) && (
                <p className="hint">Neopets’ start-up and score files are replaced locally, so scores are not sent to Neopets.</p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (<div><dt>{label}</dt><dd>{children}</dd></div>);
}
