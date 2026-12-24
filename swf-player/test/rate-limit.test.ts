import assert from "node:assert/strict";
import { test } from "node:test";
import { RateLimiter, visitorFrom } from "../lib/rate-limit.ts";

const limits = { perVisitor: 3, total: 5, perVisitorAtOnce: 2, totalAtOnce: 3 };
const run = (limiter: RateLimiter, visitor: string, now: number) => {
  const result = limiter.start(visitor, now);
  if (typeof result === "function") result();
  return typeof result === "function" ? "ok" : result;
};

test("limits each visitor per minute, then lets them back in", () => {
  const limiter = new RateLimiter(limits);
  assert.deepEqual([0, 1000, 2000].map((t) => run(limiter, "a", t)), ["ok", "ok", "ok"]);
  assert.equal(run(limiter, "a", 10_000), 50);
  assert.equal(run(limiter, "b", 10_000), "ok");
  assert.equal(run(limiter, "a", 60_000), "ok");
});

test("limits everyone together", () => {
  const limiter = new RateLimiter(limits);
  for (const visitor of ["a", "b", "c", "d", "e"]) assert.equal(run(limiter, visitor, 0), "ok");
  assert.equal(run(limiter, "f", 0), 60);
});

test("limits downloads at once, and ending twice frees only one place", () => {
  const limiter = new RateLimiter(limits);
  const first = limiter.start("a", 0) as () => void;
  limiter.start("a", 0);
  assert.equal(limiter.start("a", 0), 5);
  first();
  first();
  assert.equal(typeof limiter.start("a", 0), "function");
  assert.equal(typeof limiter.start("b", 0), "function");
  assert.equal(limiter.start("c", 0), 5);
});

test("tells visitors apart by an address they can't make up", () => {
  const from = (value?: string) => visitorFrom(new Headers(value ? { "x-forwarded-for": value } : {}));
  assert.equal(from("6.6.6.6, 1.2.3.4"), "1.2.3.4");
  assert.equal(from("::ffff:1.2.3.4"), "1.2.3.4");
  assert.equal(from("2001:db8:1:2::5"), from("2001:0db8:1:2:aaaa:bbbb:cccc:dddd"));
  assert.notEqual(from("2001:db8:1:2::5"), from("2001:db8:1:3::5"));
  assert.equal(from("::1"), "0:0:0:0");
  assert.equal(from("nonsense"), "unknown");
  assert.equal(from(), "unknown");
});
