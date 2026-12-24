import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { isPublicAddress } from "@/lib/address.ts";
import { RateLimiter, visitorFrom } from "@/lib/rate-limit.ts";
import { isSwf } from "@/lib/swf.ts";

/*
 * Browsers can't read files from most old game sites directly (no CORS headers),
 * so the server downloads the SWF and passes it on. It only connects to public
 * addresses and only returns SWF files.
 */
export const runtime = "nodejs";

const MAX_BYTES = 64 * 1024 * 1024;
const TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 5;
/** Per minute, and at once. Kept in memory, so each server process counts separately. */
const limiter = new RateLimiter({ perVisitor: 10, total: 120, perVisitorAtOnce: 2, totalAtOnce: 8 });

class DownloadError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

const PRIVATE = "That address is on a private network. Use “Open file” for files on this computer.";

// Checked at connection time, so a hostname can't resolve differently afterwards.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address)))
      return callback(new DownloadError(PRIVATE, 400), "", 0);
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

function get(url: URL, signal: AbortSignal): Promise<{ redirect: string } | { body: Buffer }> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) throw new DownloadError(PRIVATE, 400);
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.get(
      url,
      { lookup: publicLookup, signal, headers: { "User-Agent": "swf-player/1.0", Accept: "*/*" } },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location) {
          response.destroy();
          return resolve({ redirect: response.headers.location });
        }
        if (status !== 200) {
          response.destroy();
          return reject(new DownloadError(
            status === 404 ? "There is no file at that address (404)." : `The site answered with error ${status}.`,
          ));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            reject(new DownloadError("That file is larger than the 64 MB limit.", 413));
            response.destroy();
          } else chunks.push(chunk);
        });
        response.on("end", () => resolve({ body: Buffer.concat(chunks) }));
        response.on("error", reject);
      },
    );
    request.on("error", reject);
  });
}

export async function GET(request: Request) {
  // Other websites must not be able to use this as a proxy.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("Only this page can use the downloader.", 403);

  let url: URL;
  try {
    url = new URL(new URL(request.url).searchParams.get("url") ?? "");
  } catch {
    return fail("That is not a complete web address. It should start with https:// or http://", 400);
  }

  const finish = limiter.start(visitorFrom(request.headers));
  if (typeof finish === "number") {
    const wait = `${finish} ${finish === 1 ? "second" : "seconds"}`;
    return fail(`Too many downloads right now. Try again in ${wait}, or use Open file.`, 429, { "Retry-After": String(finish) });
  }

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)]);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (url.protocol !== "http:" && url.protocol !== "https:")
        return fail("Only http:// and https:// addresses can be downloaded.", 400);
      const result = await get(url, signal);
      if ("redirect" in result) {
        url = new URL(result.redirect, url);
        continue;
      }
      if (!isSwf(result.body)) return fail("That address has a file, but it is not a SWF.", 415);
      return new Response(new Uint8Array(result.body), {
        headers: {
          "Content-Type": "application/x-shockwave-flash",
          "Content-Disposition": "attachment",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    }
    return fail("That address redirects too many times.", 502);
  } catch (error) {
    if (error instanceof DownloadError) return fail(error.message, error.status);
    const code = (error as NodeJS.ErrnoException).code;
    const name = (error as Error).name;
    if (name === "TimeoutError" || name === "AbortError" || code === "ABORT_ERR") return fail("The site took too long to answer.", 504);
    if (code === "ENOTFOUND") return fail("No site exists at that address. Check the spelling.", 502);
    return fail("The site could not be reached.", 502);
  } finally {
    finish();
  }
}

function fail(message: string, status: number, headers?: Record<string, string>) {
  return Response.json({ error: message }, { status, headers });
}
