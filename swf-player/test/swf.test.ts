import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { isPublicAddress } from "../lib/address.ts";
import { fileNameFor, titleFromName, titleOf } from "../lib/title.ts";
import { nameFromUrl } from "../lib/download.ts";
import { readSwf } from "../lib/swf.ts";

const game = new Uint8Array(await readFile(new URL("../../sample-swf-files/chia-bomber.swf", import.meta.url)));

test("reads the bundled game", async () => {
  const info = await readSwf(game);
  assert.equal(info.version, 6);
  assert.equal(info.compression, "Zlib");
  assert.equal(info.unpackedSize, 271687);
  const body = info.body!;
  assert.deepEqual([body.width, body.height, body.frameRate, body.frameCount], [660, 450, 24, 40]);
  assert.equal(body.background, "#ffffff");
  assert.equal(body.truncated, false);
  assert.equal(body.contents.find((c) => c.name === "Sounds")?.count, 8);
  assert.ok(body.links.includes("http://images.neopets.com/games/high_scores/include_movie.swf"));
});

test("rejects files that are not SWF", async () => {
  await assert.rejects(readSwf(new TextEncoder().encode("<!doctype html>")), /not a SWF/);
});

test("survives cut-off files", async () => {
  const info = await readSwf(game.slice(0, 60_000));
  assert.equal(info.body!.truncated, true);
  await assert.rejects(readSwf(game.slice(0, 9)), /damaged/);
});

test("reads LZMA files from the header alone", async () => {
  const bytes = new Uint8Array([0x5a, 0x57, 0x53, 13, 0, 1, 0, 0, 0, 0]);
  const info = await readSwf(bytes);
  assert.equal(info.compression, "LZMA");
  assert.equal(info.body, null);
});

test("only treats internet addresses as public", () => {
  for (const a of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "169.254.169.254", "172.20.0.1", "0.0.0.0", "::1", "::ffff:127.0.0.1", "fd00::1", "fe80::1", "2002:7f00:1::", "64:ff9b::7f00:1", "nope"])
    assert.equal(isPublicAddress(a), false, a);
  for (const a of ["1.1.1.1", "104.16.0.1", "2606:4700::1111"]) assert.equal(isPublicAddress(a), true, a);
});

test("names downloads after the address", () => {
  assert.equal(nameFromUrl("https://a.com/games/my%20game.swf?r=1"), "my game.swf");
  assert.equal(nameFromUrl("https://a.com/"), "movie.swf");
  assert.equal(nameFromUrl("https://a.com/bad%zz"), "bad%zz.swf");
});

test("turns file names into titles", () => {
  assert.equal(titleFromName("chia-bomber.swf"), "Chia Bomber");
  assert.equal(titleFromName("ice_cream  factory.SWF"), "Ice Cream Factory");
  assert.equal(titleFromName("NeoQuest II.swf"), "NeoQuest II");
  assert.equal(titleFromName(".swf"), ".swf");
  assert.equal(titleOf({ name: "g57_graveyard.swf", title: "Ice Cream Factory" }), "Ice Cream Factory");
});

test("makes safe file names from typed titles", () => {
  assert.equal(fileNameFor("Ice Cream Factory"), "Ice Cream Factory.swf");
  assert.equal(fileNameFor("NeoQuest II.swf"), "NeoQuest II.swf");
  assert.equal(fileNameFor("What: a/b?"), "What a b.swf");
  assert.equal(fileNameFor("???"), "movie.swf");
});
