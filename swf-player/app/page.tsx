import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Workspace } from "@/components/workspace.tsx";
import { sampleFrom } from "@/lib/samples.ts";

/** The sample games, as copied from ../sample-swf-files by scripts/copy-assets.mjs. Read when the site is built. */
function listSamples() {
  const names = readdirSync(join(process.cwd(), "public", "games")).filter((name) => /\.swf$/i.test(name));
  return names.sort((a, b) => a.localeCompare(b)).map(sampleFrom);
}

export default function Page() {
  return <Workspace samples={listSamples()} />;
}
