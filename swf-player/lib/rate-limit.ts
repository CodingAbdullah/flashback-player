import { isIP } from "node:net";

export type Limits = { perVisitor: number; total: number; perVisitorAtOnce: number; totalAtOnce: number };

const WINDOW_MS = 60_000;

/** Limits how many jobs start per minute and run at once, for each visitor and for everyone together. */
export class RateLimiter {
  readonly #limits: Limits;
  /** Starts within the last minute, oldest first. Never longer than the total limit. */
  #recent: { visitor: string; at: number }[] = [];
  #running: string[] = [];

  constructor(limits: Limits) {
    this.#limits = limits;
  }

  /** Returns a function to call when the job ends, or the seconds to wait if it can't start now. */
  start(visitor: string, now = Date.now()): (() => void) | number {
    this.#recent = this.#recent.filter((r) => now - r.at < WINDOW_MS);
    const mine = this.#recent.filter((r) => r.visitor === visitor);
    const full =
      mine.length >= this.#limits.perVisitor ? mine : this.#recent.length >= this.#limits.total ? this.#recent : null;
    if (full) return Math.ceil((full[0].at + WINDOW_MS - now) / 1000);
    if (
      this.#running.length >= this.#limits.totalAtOnce ||
      this.#running.filter((v) => v === visitor).length >= this.#limits.perVisitorAtOnce
    )
      return 5;

    this.#recent.push({ visitor, at: now });
    this.#running.push(visitor);
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      this.#running.splice(this.#running.indexOf(visitor), 1);
    };
  }
}

/**
 * Identifies a visitor by address. The last X-Forwarded-For entry is the one added by the nearest proxy;
 * earlier ones come from the visitor and can be made up.
 */
export function visitorFrom(headers: Headers): string {
  const address = headers.get("x-forwarded-for")?.split(",").pop()?.trim().replace(/^::ffff:(?=\d+\.)/i, "") ?? "";
  if (isIP(address) !== 6) return isIP(address) ? address : "unknown";
  // One IPv6 connection usually has a whole /64 of addresses, so count them as one visitor.
  const [head, tail] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}
