// Old Neopets games stop on their first frame until two helper movies load:
//   bios.swf          starts the game once the score library is ready
//   include_movie.swf the score library (gone from Neopets' servers)
// This writes small stand-ins for both. They keep score locally and send nothing.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "compat");

const u16 = (n) => [n & 255, (n >> 8) & 255];
const u32 = (n) => [...u16(n & 0xffff), ...u16(n >>> 16)];
const str = (s) => [...Buffer.from(s, "latin1"), 0];

// --- ActionScript 1 bytecode ---
const long = (code, body) => [code, ...u16(body.length), ...body];
const push = (...values) =>
  long(0x96, values.flatMap((v) => (typeof v === "string" ? [0, ...str(v)] : [7, ...u32(v)])));
const GET_VAR = [0x1c], GET = [0x4e], SET = [0x4f], POP = [0x17], ADD = [0x47], RETURN = [0x3e];
const CALL_METHOD = [0x52], NEW = [0x40], PLAY = [0x06], STOP = [0x07];
const fn = (params, body) => [
  ...long(0x9b, [...str(""), ...u16(params.length), ...params.flatMap(str), ...u16(body.length)]),
  ...body,
];
/** Reads a dotted path such as "_level100.include.evar". */
const read = (path) => {
  const [first, ...rest] = path.split(".");
  return [...push(first), ...GET_VAR, ...rest.flatMap((p) => [...push(p), ...GET])];
};
/** Assigns the value produced by `value` to a dotted path. */
const assign = (path, value) => {
  const at = path.lastIndexOf(".");
  return [...read(path.slice(0, at)), ...push(path.slice(at + 1)), ...value, ...SET];
};
const newObject = [...push(0, "Object"), ...NEW];
const loadLevel = (url, level) => [...push(url, `_level${level}`), 0x9a, 1, 0, 0];
const gotoFrame = (n) => long(0x81, u16(n - 1));
const unless = (condition, body) => [...condition, ...long(0x9d, u16(body.length)), ...body];

// --- SWF container ---
const tag = (code, body = []) => [...u16((code << 6) | 63), ...u32(body.length), ...body];
const movie = (frames) => {
  const body = [
    0x00, // empty stage rectangle
    0, 24, // 24 frames per second
    ...u16(frames.length),
    ...frames.flatMap((code) => [...tag(12, [...code, 0]), ...tag(1)]),
    ...tag(0),
  ];
  return Buffer.from([...Buffer.from("FWS"), 6, ...u32(body.length + 8), ...body]);
};

const lib = "this.include";
const include = movie([
  [
    ...assign(lib, newObject),
    ...assign(`${lib}.reset`, fn([], [])),
    ...assign(`${lib}.resetvar`, fn([], [])),
    // evar: the counter games use for score and lives. Games also read .value directly.
    ...assign(`${lib}.evar`, fn(["n"], assign("this.value", read("n")))),
    ...assign(`${lib}.evar.prototype.show`, fn([], [...read("this.value"), ...RETURN])),
    ...assign(`${lib}.evar.prototype.changeto`, fn(["n"], assign("this.value", read("n")))),
    ...assign(`${lib}.evar.prototype.changeby`, fn(["n"], assign("this.value", [...read("this.value"), ...read("n"), ...ADD]))),
    // NeoStatus: usage reporting, silenced
    ...assign(`${lib}.NeoStatus`, fn([], [])),
    ...assign(`${lib}.NeoStatus.prototype.sendTag`, fn([], [])),
    ...assign(`${lib}.ready`, push(1)),
    ...STOP,
  ],
]);

const shared = "_level100.include";
const bios = movie([
  loadLevel("http://images.neopets.com/games/high_scores/include_movie.swf", 100),
  [],
  // Loop between frames 2 and 3 until the library has run.
  unless(read(`${shared}.ready`), [...gotoFrame(2), ...PLAY]),
  [
    ...["resetall", "resetvar", "evar"].flatMap((name) =>
      assign(`_level0.${name}`, read(`${shared}.${name === "resetall" ? "reset" : name}`)),
    ),
    ...assign("this._parent._visible", push(0)),
    ...push(0), ...read("this._parent._parent"), ...push("play"), ...CALL_METHOD, ...POP,
    ...STOP,
  ],
]);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "include_movie.swf"), include);
writeFileSync(join(out, "bios.swf"), bios);
