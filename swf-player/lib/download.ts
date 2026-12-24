/** Downloads a SWF through this app's server, which can reach sites the browser can't read. */
export async function downloadSwf(address: string): Promise<{ bytes: Uint8Array; name: string; url: string }> {
  const url = /^[a-z][a-z\d+.-]*:\/\//i.test(address) ? address : `https://${address}`;
  const response = await fetch(`/api/download?url=${encodeURIComponent(url)}`);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? `The download failed with error ${response.status}.`);
  }
  return { bytes: new Uint8Array(await response.arrayBuffer()), name: nameFromUrl(url), url };
}

export function nameFromUrl(url: string): string {
  let name = new URL(url).pathname.split("/").pop() || "movie";
  try {
    name = decodeURIComponent(name);
  } catch {} // keep the encoded name
  return /\.swf$/i.test(name) ? name : `${name}.swf`;
}

/** Hands the visitor a copy of a file. */
export function saveToDisk(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/x-shockwave-flash" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
