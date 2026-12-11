// 만든 파일(web/build.mjs). 고치지 말고 web/ 와 orca-plugin/ 을 고친 뒤 cd web && npm run build.

// src/main.ts
import { spawn } from "node:child_process";
import { appendFile, mkdir as mkdir4 } from "node:fs/promises";
import { homedir as homedir3 } from "node:os";
import { join as join7 } from "node:path";
import { fileURLToPath } from "node:url";

// ../orca-plugin/src/lib/scan.ts
import { mkdir as mkdir3, readdir as readdir2, readFile as readFile2 } from "node:fs/promises";
import { homedir as homedir2 } from "node:os";
import { join as join3 } from "node:path";

// ../orca-plugin/src/lib/types.ts
var PART_KINDS = ["MCP \uB3C4\uAD6C", "\uC2A4\uD0AC", "\uD6C5", "\uBAA8\uB4DC", "\uC2A4\uD06C\uB9BD\uD2B8", "\uD30C\uC77C", "\uB3C4\uAD6C", "\uC2DC\uD5D8", "\uC5D0\uC774\uC804\uD2B8"];

// ../orca-plugin/src/lib/cards.ts
var GLOBAL_KINDS = ["MCP \uB3C4\uAD6C", "\uC2A4\uD0AC", "\uD6C5", "\uBAA8\uB4DC", "\uC5D0\uC774\uC804\uD2B8"];
function cardKey(file, node) {
  if (!node.part || !PART_KINDS.includes(node.kind)) return null;
  const global = GLOBAL_KINDS.includes(node.kind) || node.part.where?.[0]?.startsWith("~");
  return `${global ? "global" : file.project}:${node.part.key ?? node.label}`;
}
function decideCard(old, incoming) {
  return old?.src && incoming.guess ? "keep" : "replace";
}

// ../orca-plugin/src/lib/board.ts
var emptyBoard = () => ({ diagrams: {}, cards: {} });
function ingest(board, file) {
  if (Object.hasOwn(board.diagrams, file.id)) return board;
  const cards = { ...board.cards };
  for (const node of file.nodes) {
    const key = cardKey(file, node);
    if (key === null || decideCard(cards[key], node.part) === "keep") continue;
    cards[key] = { ...node.part, kind: node.kind, label: node.label, from: file.id };
  }
  return { diagrams: { ...board.diagrams, [file.id]: file }, cards };
}

// ../orca-plugin/src/lib/check-file.ts
var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var json = (v) => JSON.stringify(v);
var len = (s) => [...s].length;
var ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
var KINDS = [...PART_KINDS, "\uB2E8\uACC4", "\uD310\uB2E8", "\uACB0\uACFC"];
function text(e, path, v, max = Infinity) {
  if (v === void 0) e.push(`${path}: \uC5C6\uB2E4`);
  else if (typeof v !== "string") e.push(`${path}: \uAE00\uC774\uC5B4\uC57C \uD55C\uB2E4`);
  else if (len(v) === 0) e.push(`${path}: \uC5C6\uB2E4`);
  else if (len(v) > max) e.push(`${path}: ${max}\uC790 \uC774\uD558\uC5EC\uC57C \uD55C\uB2E4 (\uC9C0\uAE08 ${len(v)}\uC790)`);
  else return true;
  return false;
}
var choice = (e, path, v, allowed) => {
  if (v === void 0 || v === "") e.push(`${path}: \uC5C6\uB2E4`);
  else if (!allowed.includes(v)) e.push(`${path}: \uC815\uD574\uC9C4 \uAC12\uC774 \uC544\uB2C8\uB2E4 (${json(v)})`);
};
var unknownKeys = (e, prefix, o, known) => {
  for (const k of Object.keys(o)) if (!known.includes(k)) e.push(`${prefix ? `${prefix}.${k}` : k}: \uBAA8\uB974\uB294 \uCE78\uC774\uB2E4`);
};
function checkPart(e, p, c, isMod, fallback) {
  if (!isObj(c)) return void e.push(`${p}: \uAC1D\uCCB4\uC5EC\uC57C \uD55C\uB2E4`);
  if (c.key !== void 0) text(e, `${p}.key`, c.key, 60);
  text(e, `${p}.is`, c.is, 200);
  if (c.who !== void 0) text(e, `${p}.who`, c.who, 200);
  else if (isMod) e.push(`${p}.who: \uC5C6\uB2E4 (\uBAA8\uB4DC \uBD80\uD488\uC740 \uD544\uC218)`);
  if (c.io !== void 0) {
    if (!Array.isArray(c.io)) e.push(`${p}.io: \uBC30\uC5F4\uC774\uC5B4\uC57C \uD55C\uB2E4`);
    else if (c.io.length !== 2) e.push(`${p}.io: [\uC778\uD48B, \uC544\uC6C3\uD48B] \uB450 \uCE78\uC774\uC5B4\uC57C \uD55C\uB2E4`);
    else c.io.forEach((x, j) => typeof x === "string" || e.push(`${p}.io[${j}]: \uAE00\uC774\uC5B4\uC57C \uD55C\uB2E4`));
  }
  if (c.me !== void 0) text(e, `${p}.me`, c.me, 200);
  if (c.when !== void 0) text(e, `${p}.when`, c.when, 200);
  if (c.where !== void 0) {
    if (!Array.isArray(c.where)) e.push(`${p}.where: \uBC30\uC5F4\uC774\uC5B4\uC57C \uD55C\uB2E4`);
    else if (c.where.length < 1 || c.where.length > 6) e.push(`${p}.where: 1~6\uCE78\uC774\uC5B4\uC57C \uD55C\uB2E4 (\uC9C0\uAE08 ${c.where.length}\uCE78)`);
    else c.where.forEach((x, j) => text(e, `${p}.where[${j}]`, x, 60));
  }
  const hasSrc = c.src !== void 0;
  const hasGuess = c.guess !== void 0;
  if (hasSrc === hasGuess) e.push(`${p}: src \uC640 guess \uC911 \uC815\uD655\uD788 \uD558\uB098\uB9CC \uC788\uC5B4\uC57C \uD55C\uB2E4`);
  if (hasSrc) {
    text(e, `${p}.src`, c.src, 200);
    if (fallback) e.push(`${p}.src: \uB300\uC2E0 \uADF8\uB9B0 \uADF8\uB9BC\uC5D0\uB294 \uC4F8 \uC218 \uC5C6\uB2E4`);
  }
  if (hasGuess && c.guess !== true) e.push(`${p}.guess: \uC815\uD574\uC9C4 \uAC12\uC774 \uC544\uB2C8\uB2E4 (${json(c.guess)})`);
  unknownKeys(e, p, c, ["key", "is", "who", "io", "me", "when", "where", "src", "guess"]);
}
function checkNode(e, i, n, seen, fallback) {
  const p = `nodes[${i}]`;
  if (!isObj(n)) return void e.push(`${p}: \uAC1D\uCCB4\uC5EC\uC57C \uD55C\uB2E4`);
  if (text(e, `${p}.id`, n.id, 12)) {
    if (seen.has(n.id)) e.push(`${p}.id: \uACB9\uCE5C\uB2E4 (${json(n.id)})`);
    seen.add(n.id);
  }
  text(e, `${p}.label`, n.label, 20);
  if (n.kind === void 0 || n.kind === "") e.push(`${p}.kind: \uC5C6\uB2E4`);
  else if (!KINDS.includes(n.kind)) e.push(`${p}.kind: \uC815\uD574\uC9C4 \uC885\uB958\uAC00 \uC544\uB2C8\uB2E4 (${json(n.kind)})`);
  else if (PART_KINDS.includes(n.kind)) {
    if (n.part === void 0) e.push(`${p}.part: \uC5C6\uB2E4 (\uBD80\uD488 \uC885\uB958\uB294 \uD544\uC218)`);
    else checkPart(e, `${p}.part`, n.part, n.kind === "\uBAA8\uB4DC", fallback);
    if (n.does !== void 0) e.push(`${p}.does: \uBD80\uD488\uC774 \uC544\uB2CC \uC0C1\uC790\uC5D0\uB9CC \uC4F4\uB2E4`);
  } else {
    if (n.part !== void 0) e.push(`${p}.part: \uBD80\uD488 \uC885\uB958\uC5D0\uB9CC \uC4F4\uB2E4`);
    if (n.does !== void 0) text(e, `${p}.does`, n.does, 200);
  }
  unknownKeys(e, p, n, ["id", "label", "kind", "part", "does"]);
}
function checkEdge(e, i, x, ids) {
  const p = `edges[${i}]`;
  if (!isObj(x)) return void e.push(`${p}: \uAC1D\uCCB4\uC5EC\uC57C \uD55C\uB2E4`);
  for (const k of ["from", "to"]) {
    if (text(e, `${p}.${k}`, x[k]) && ids && !ids.has(x[k])) e.push(`${p}.${k}: \uC5C6\uB294 \uB178\uB4DC\uB2E4 (${json(x[k])})`);
  }
  if (x.label !== void 0) text(e, `${p}.label`, x.label, 12);
  unknownKeys(e, p, x, ["from", "to", "label"]);
}
function checkTerms(e, raw) {
  if (!Array.isArray(raw)) return void e.push("terms: \uBC30\uC5F4\uC774\uC5B4\uC57C \uD55C\uB2E4");
  if (raw.length > 40) return void e.push(`terms: 40\uAC1C \uC774\uD558\uC5EC\uC57C \uD55C\uB2E4 (\uC9C0\uAE08 ${raw.length}\uAC1C)`);
  const seen = /* @__PURE__ */ new Set();
  raw.forEach((entry, i) => {
    const p = `terms[${i}]`;
    if (!isObj(entry)) return void e.push(`${p}: \uAC1D\uCCB4\uC5EC\uC57C \uD55C\uB2E4`);
    const term = typeof entry.term === "string" ? entry.term.trim() : entry.term;
    const means = typeof entry.means === "string" ? entry.means.trim() : entry.means;
    const termOk = text(e, `${p}.term`, term, 60);
    const meansOk = text(e, `${p}.means`, means, 200);
    if (termOk && meansOk) {
      if (seen.has(term)) e.push(`${p}.term: \uACB9\uCE5C\uB2E4 (${json(term)})`);
      seen.add(term);
    }
    unknownKeys(e, p, entry, ["term", "means"]);
  });
}
function checkDiagramFile(raw) {
  if (!isObj(raw)) return ["\uC785\uB825: \uAC1D\uCCB4\uC5EC\uC57C \uD55C\uB2E4"];
  const f = raw;
  const e = [];
  if (f.v === void 0) e.push("v: \uC5C6\uB2E4");
  else if (f.v !== 1 && f.v !== 2) e.push(`v: \uC815\uD574\uC9C4 \uAC12\uC774 \uC544\uB2C8\uB2E4 (${json(f.v)})`);
  text(e, "id", f.id);
  text(e, "session", f.session);
  choice(e, "sessionKind", f.sessionKind, ["workspace", "bot"]);
  text(e, "workspacePath", f.workspacePath);
  text(e, "project", f.project);
  if (text(e, "createdAt", f.createdAt) && !(ISO.test(f.createdAt) && !isNaN(Date.parse(f.createdAt)))) e.push("createdAt: ISO \uB0A0\uC9DC\uC5EC\uC57C \uD55C\uB2E4");
  text(e, "turnId", f.turnId);
  if (f.reask === void 0) e.push("reask: \uC5C6\uB2E4");
  else if (typeof f.reask !== "boolean") e.push("reask: \uCC38/\uAC70\uC9D3\uC774\uC5B4\uC57C \uD55C\uB2E4");
  choice(e, "via", f.via, ["agent", "fallback"]);
  text(e, "title", f.title, 40);
  let ids = null;
  if (f.nodes === void 0) e.push("nodes: \uC5C6\uB2E4");
  else if (!Array.isArray(f.nodes)) e.push("nodes: \uBC30\uC5F4\uC774\uC5B4\uC57C \uD55C\uB2E4");
  else if (f.nodes.length < 1 || f.nodes.length > 10) e.push(`nodes: 1~10\uAC1C\uC5EC\uC57C \uD55C\uB2E4 (\uC9C0\uAE08 ${f.nodes.length}\uAC1C)`);
  else {
    const seen = /* @__PURE__ */ new Set();
    const before = e.length;
    f.nodes.forEach((n, i) => checkNode(e, i, n, seen, f.via === "fallback"));
    if (e.length === before) ids = seen;
  }
  if (f.edges !== void 0) {
    if (!Array.isArray(f.edges)) e.push("edges: \uBC30\uC5F4\uC774\uC5B4\uC57C \uD55C\uB2E4");
    else if (f.edges.length > 20) e.push(`edges: 20\uAC1C \uC774\uD558\uC5EC\uC57C \uD55C\uB2E4 (\uC9C0\uAE08 ${f.edges.length}\uAC1C)`);
    else f.edges.forEach((x, i) => checkEdge(e, i, x, ids));
  }
  if (f.v === 2 && f.terms !== void 0) checkTerms(e, f.terms);
  const known = ["v", "id", "session", "sessionKind", "workspacePath", "project", "createdAt", "turnId", "reask", "via", "title", "nodes", "edges"];
  if (f.v === 2) known.push("terms");
  unknownKeys(e, "", f, known);
  return e;
}

// ../orca-plugin/src/lib/focus.ts
var norm = (p) => p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
function rowAt(rows, path) {
  const found = rows.filter((r) => norm(r.path) === norm(path));
  return found.length === 1 ? found[0] : null;
}
function labelOf(rows, path) {
  const r = rowAt(rows, path);
  if (!r?.project) return null;
  return r.project === r.name ? r.name : `${r.project} \xB7 ${r.name}`;
}
function mainAfter(prev, focusPath, has) {
  if (focusPath === null) return null;
  return has(focusPath) ? focusPath : prev;
}
function mainPool(desc, main2) {
  const pool = desc.filter((f) => norm(f.workspacePath) === main2);
  return pool.length > 0 ? pool : desc;
}
var Focus = class {
  rows = [];
  focusId = null;
  main = null;
  fresh = /* @__PURE__ */ new Set();
  setRows(rows) {
    this.rows = rows;
  }
  setFocus(id) {
    this.focusId = id;
  }
  /** 포커스된 작업공간의 경로. 모르는 id 면(목록이 아직 없거나 봇 채팅 등) null. */
  focusPath() {
    const r = this.rows.find((x) => x.id === this.focusId);
    return r ? norm(r.path) : null;
  }
  sync(board) {
    const has = (p) => Object.values(board.diagrams).some((f) => norm(f.workspacePath) === p);
    this.main = mainAfter(this.main, this.focusPath(), has);
    if (this.main !== null) this.fresh.delete(this.main);
  }
  /** 새로 들어온 그림: 메인이 아닌 곳에서 왔으면 그 묶음에 "새 그림" 표시. */
  added(files, board) {
    this.sync(board);
    for (const f of files) if (this.main !== null && norm(f.workspacePath) !== this.main) this.fresh.add(norm(f.workspacePath));
  }
  view(board) {
    this.sync(board);
    return { main: this.main, focus: this.focusId, label: (p) => labelOf(this.rows, p), fresh: (p) => this.fresh.has(norm(p)) };
  }
};

// ../orca-plugin/src/lib/lock.ts
import { mkdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
var STALE_MS = 6e4;
async function tryLock(dir, now = Date.now()) {
  const path = join(dir, ".lock");
  const release = () => rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 10 });
  const take = async () => {
    try {
      await mkdir(path);
      return "taken";
    } catch (e) {
      const code = e.code;
      if (code === "EPERM") return null;
      if (code === "EEXIST") return "exists";
      throw e;
    }
  };
  const first = await take();
  if (first !== "exists") return first === "taken" ? release : null;
  const age = await stat(path).then((s) => now - s.mtimeMs, () => 0);
  if (age < STALE_MS) return null;
  await rm(path, { recursive: true, force: true });
  return await take() === "taken" ? release : null;
}
function busyWatch() {
  let since;
  let warned = false;
  return {
    busy(now) {
      since ??= now;
      if (warned || now - since < STALE_MS) return false;
      warned = true;
      return true;
    },
    free() {
      since = void 0;
      warned = false;
    }
  };
}

// ../orca-plugin/src/lib/store.ts
import { createHash } from "node:crypto";
import { mkdir as mkdir2, readdir, readFile, rename, rm as rm2, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join as join2 } from "node:path";
var defaultBoardDir = () => join2(homedir(), ".orca-concept-board", "board");
async function replace(from, to) {
  try {
    await rename(from, to);
  } catch {
    await rm2(to, { force: true });
    await rename(from, to);
  }
}
async function writeAtomic(path, text3) {
  await mkdir2(dirname(path), { recursive: true });
  const tmp = join2(dirname(path), `.${basename(path)}.tmp`);
  await writeFile(tmp, text3, "utf8");
  await replace(tmp, path);
}
var fileOf = (dir, id) => join2(dir, "diagrams", createHash("sha1").update(id).digest("hex") + ".json");
var plain = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var missing = (e) => e.code === "ENOENT";
async function loadBoard(dir, bad = []) {
  const diagrams = {};
  let names = [];
  try {
    names = await readdir(join2(dir, "diagrams"));
  } catch (e) {
    if (!missing(e)) throw e;
  }
  for (const name of names.filter((n) => n.endsWith(".json") && !n.startsWith("."))) {
    try {
      const f = JSON.parse(await readFile(join2(dir, "diagrams", name), "utf8"));
      if (checkDiagramFile(f).length === 0) diagrams[f.id] = f;
      else bad.push(name);
    } catch {
      bad.push(name);
    }
  }
  let cards = {};
  try {
    cards = JSON.parse(await readFile(join2(dir, "cards.json"), "utf8"));
  } catch (e) {
    if (!missing(e)) throw e;
  }
  if (!plain(cards)) throw new Error("cards.json \uC758 \uBAA8\uC591\uC774 \uB2E4\uB974\uB2E4");
  return { diagrams, cards };
}
async function saveBoard(dir, prev, next) {
  if (next.cards !== prev.cards) await writeAtomic(join2(dir, "cards.json"), JSON.stringify(next.cards));
  for (const id of Object.keys(next.diagrams)) {
    if (!Object.hasOwn(prev.diagrams, id)) await writeAtomic(fileOf(dir, id), JSON.stringify(next.diagrams[id]));
  }
}
async function refreshBoard(dir, board) {
  let names = [];
  try {
    names = await readdir(join2(dir, "diagrams"));
  } catch (e) {
    if (!missing(e)) throw e;
  }
  const known = new Set(Object.keys(board.diagrams).map((id) => basename(fileOf(dir, id))));
  const added = {};
  for (const name of names.filter((n) => n.endsWith(".json") && !n.startsWith(".") && !known.has(n))) {
    try {
      const f = JSON.parse(await readFile(join2(dir, "diagrams", name), "utf8"));
      if (checkDiagramFile(f).length === 0) added[f.id] = f;
    } catch {
    }
  }
  let text3 = null;
  try {
    text3 = await readFile(join2(dir, "cards.json"), "utf8");
  } catch (e) {
    if (!missing(e)) throw e;
  }
  const cards = text3 === null || text3 === JSON.stringify(board.cards) ? board.cards : JSON.parse(text3);
  if (!plain(cards)) throw new Error("cards.json \uC758 \uBAA8\uC591\uC774 \uB2E4\uB974\uB2E4");
  if (Object.keys(added).length === 0 && cards === board.cards) return board;
  return { diagrams: { ...board.diagrams, ...added }, cards };
}
async function moveIn(dir, stored) {
  const disk = await loadBoard(dir);
  const next = { diagrams: { ...stored.diagrams, ...disk.diagrams }, cards: { ...stored.cards, ...disk.cards } };
  await saveBoard(dir, { diagrams: disk.diagrams, cards: {} }, next);
  return next;
}

// ../orca-plugin/src/lib/view.ts
var STALE_MS2 = 7 * 24 * 60 * 60 * 1e3;
var PAGE_BYTES = 256 * 1024;
var PAGE_MAX = 24;
var REFS = 5;
var SIBS = 10;
var cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
var oldestFirst = (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || cmp(a.id, b.id);
var newestFirst = (a, b) => oldestFirst(b, a);
var ref = (f) => ({ id: f.id, title: f.title, session: f.session, createdAt: f.createdAt, reask: f.reask, via: f.via });
var bytes = (v) => Buffer.byteLength(JSON.stringify(v));
var parentOf = (c) => c.where?.slice(0, -1).join("/");
var push = (m, k, v) => (m.get(k) ?? m.set(k, []).get(k)).push(v);
function indexOf(board) {
  const desc = Object.values(board.diagrams).sort(newestFirst);
  const uses = /* @__PURE__ */ new Map();
  for (const f of desc) for (const key of new Set(f.nodes.map((n) => cardKey(f, n)))) if (key !== null) push(uses, key, f);
  const places = /* @__PURE__ */ new Map();
  for (const c of Object.values(board.cards)) {
    const parent = parentOf(c);
    if (parent) push(places, parent, c.label);
  }
  return { desc, uses, places };
}
function bag(board, ix) {
  const p = { diagrams: {}, cards: {}, nodeKeys: {}, usage: {} };
  const addCard = (key) => {
    const card = board.cards[key];
    if (!card || Object.hasOwn(p.cards, key)) return 0;
    const files = ix.uses.get(key) ?? [];
    const parent = parentOf(card);
    const sib = parent ? [...new Set(ix.places.get(parent))].filter((l) => l !== card.label).slice(0, SIBS) : [];
    const use = { n: files.length, refs: files.slice(0, REFS).map((f) => ({ id: f.id, title: f.title })), sib };
    p.cards[key] = card;
    p.usage[key] = use;
    return bytes(card) + bytes(use) + 2 * bytes(key);
  };
  const addDiagram = (f) => {
    if (Object.hasOwn(p.diagrams, f.id)) return 0;
    const keys = f.nodes.map((n2) => cardKey(f, n2));
    p.diagrams[f.id] = f;
    p.nodeKeys[f.id] = keys;
    let n = bytes(f) + bytes(keys) + 2 * bytes(f.id);
    for (const k of new Set(keys)) if (k !== null) n += addCard(k);
    return n;
  };
  return { p, addCard, addDiagram };
}
function fill(list, offset, add) {
  const taken = [];
  let used = 0;
  for (let i = offset; i < list.length; i++) {
    if (taken.length === PAGE_MAX || taken.length > 0 && used >= PAGE_BYTES) return { taken, next: i };
    used += add(list[i]);
    taken.push(list[i]);
  }
  return { taken, next: null };
}
var partKeys = (board, kind) => Object.keys(board.cards).filter((k) => board.cards[k].kind === kind).sort((a, b) => board.cards[a].label.localeCompare(board.cards[b].label, "ko"));
var NO_FOCUS = { main: null, focus: null, label: () => null, fresh: () => false };
function buildView(board, rejected, nowMs, fv = NO_FOCUS) {
  const ix = indexOf(board);
  const { p, addDiagram } = bag(board, ix);
  const pool = mainPool(ix.desc, fv.main);
  const latest = pool[0];
  const now = latest ? pool.filter((f) => f.turnId === latest.turnId).reverse() : [];
  now.forEach(addDiagram);
  const head = (list, load) => {
    if (!load) return { n: list.length, items: [], next: list.length ? 0 : null };
    const { taken, next } = fill(list, 0, addDiagram);
    return { n: list.length, items: taken.map(ref), next };
  };
  const hard = head(ix.desc.filter((f) => f.reask), true);
  const bySession = /* @__PURE__ */ new Map();
  for (const f of ix.desc) push(bySession, f.session, f);
  const order = [...bySession].map(([name, files]) => ({ name, files, stale: nowMs - Date.parse(files[0].createdAt) > STALE_MS2 })).sort((a, b) => newestFirst(a.files[0], b.files[0]) || cmp(a.name, b.name));
  const open = order.find((s) => !s.stale);
  const sessions = order.map((s) => {
    const path = s.files[0].workspacePath;
    return { name: s.name, label: fv.label(path) ?? s.name, fresh: fv.fresh(path), stale: s.stale, ...head(s.files, s === open) };
  });
  const parts = PART_KINDS.map((kind) => ({ kind, n: partKeys(board, kind).length })).filter((x) => x.n > 0);
  return { ...p, total: ix.desc.length, now: now.map((f) => f.id), focus: fv.focus, hard, sessions, parts, rejected };
}
function buildPage(board, group, offset) {
  const ix = indexOf(board);
  const { p, addCard, addDiagram } = bag(board, ix);
  if (group === "terms") {
    const latest = /* @__PURE__ */ new Map();
    for (const f of ix.desc) for (const entry of f.terms ?? []) {
      const term = entry.term.trim();
      if (!latest.has(term)) latest.set(term, { term, means: entry.means.trim(), source: ref(f) });
    }
    const list2 = [...latest.values()].sort((a, b) => a.term.localeCompare(b.term, "ko"));
    const { taken: taken2, next: next2 } = fill(list2, offset, bytes);
    return { ...p, items: [], keys: [], terms: taken2, next: next2 };
  }
  if (group.startsWith("p:")) {
    const { taken: taken2, next: next2 } = fill(partKeys(board, group.slice(2)), offset, addCard);
    return { ...p, items: [], keys: taken2, next: next2 };
  }
  const list = group === "hard" ? ix.desc.filter((f) => f.reask) : group.startsWith("s:") ? ix.desc.filter((f) => f.session === group.slice(2)) : group.startsWith("d:") && Object.hasOwn(board.diagrams, group.slice(2)) ? [board.diagrams[group.slice(2)]] : [];
  const { taken, next } = fill(list, offset, addDiagram);
  return { ...p, items: taken.map(ref), keys: [], next };
}

// ../orca-plugin/src/lib/scan.ts
var defaultInbox = () => join3(homedir2(), ".orca-concept-board", "inbox");
async function scanInbox(dir) {
  const files = [];
  const rejected = [];
  const moves = [];
  let entries;
  try {
    entries = await readdir2(dir, { withFileTypes: true });
  } catch (e) {
    if (e.code === "ENOENT") return { files, rejected, move: async () => {
    } };
    throw e;
  }
  const names = entries.filter((e) => e.isFile() && !e.name.startsWith(".") && e.name.endsWith(".json")).map((e) => e.name).sort();
  for (const name of names) {
    let text3;
    try {
      text3 = await readFile2(join3(dir, name), "utf8");
    } catch {
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(text3.replace(/^﻿/, ""));
    } catch {
      rejected.push({ name, errors: ["JSON: \uC77D\uC744 \uC218 \uC5C6\uB2E4"] });
      moves.push({ name, to: "rejected" });
      continue;
    }
    const errors = checkDiagramFile(parsed);
    if (errors.length === 0) {
      files.push(parsed);
      moves.push({ name, to: "done" });
    } else {
      rejected.push({ name, errors });
      moves.push({ name, to: "rejected" });
    }
  }
  const move = async () => {
    let first;
    for (const { name, to } of moves) {
      try {
        await mkdir3(join3(dir, to), { recursive: true });
        await replace(join3(dir, name), join3(dir, to, name));
      } catch (e) {
        first ??= e;
      }
    }
    if (first !== void 0) throw first;
  };
  return { files, rejected, move };
}
var isBoard = (v) => {
  const o = v;
  const plain2 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
  return plain2(o) && plain2(o.diagrams) && plain2(o.cards);
};
var KEEP_REJECTED = 5;
var WARN_BYTES = 800 * 1024;
function startBoard(orca, dir, boardDir, everyMs, onAdded = () => {
}) {
  let board = emptyBoard();
  let rejected = [];
  let stopped = false;
  let running = false;
  let loading;
  const focus = new Focus();
  const load = () => loading ??= (async () => {
    const stored = await orca.storage.get("board");
    const old = stored !== null && isBoard(stored) ? stored : null;
    if (stored !== null && !old) orca.log("orca.storage \uC758 board \uBAA8\uC591\uC774 \uB2EC\uB77C \uC62E\uAE30\uC9C0 \uC54A\uB294\uB2E4");
    if (old) await moveIn(boardDir, old);
    const bad = [];
    const disk = await loadBoard(boardDir, bad);
    if (bad.length > 0) orca.log(`\uC77D\uC9C0 \uBABB\uD55C \uADF8\uB9BC \uD30C\uC77C ${bad.length}\uAC1C: ${bad.join(", ")}`);
    if (old) {
      const lost = Object.keys(old.diagrams).filter((id) => !Object.hasOwn(disk.diagrams, id));
      if (lost.length > 0) throw new Error(`orca.storage \uC5D0\uC11C \uC62E\uAE30\uC9C0 \uBABB\uD55C \uADF8\uB9BC ${lost.length}\uAC1C`);
      await orca.storage.delete("board");
    }
    board = disk;
  })().catch((e) => {
    loading = void 0;
    throw e;
  });
  let listWarned = false;
  let firstRows;
  const readRows = async () => {
    try {
      focus.setRows((await orca.host.call("workspace.list", {})).workspaces);
    } catch (e) {
      if (!listWarned) orca.log(`\uC791\uC5C5\uACF5\uAC04 \uBAA9\uB85D\uC744 \uC77D\uC9C0 \uBABB\uD588\uB2E4(\uC138\uC158 \uC774\uB984 \uADF8\uB300\uB85C, \uBA54\uC778\uC740 \uAC00\uC7A5 \uCD5C\uADFC \uADF8\uB9BC): ${String(e)}`);
      listWarned = true;
    }
  };
  let wanted = null;
  const watch = orca.events.on("workspace.changed", async ({ context }) => {
    const id = context?.workspaceId ?? null;
    if (id === wanted) return;
    wanted = id;
    await readRows();
    if (id !== wanted || stopped) return;
    focus.setFocus(id);
    orca.panels.post("board.changed", null);
  });
  let warned = false;
  const handler = orca.panels.handle("board.get", async () => {
    await load();
    await (firstRows ??= readRows());
    const view = buildView(board, rejected, Date.now(), focus.view(board));
    const bytes2 = Buffer.byteLength(JSON.stringify(view));
    if (bytes2 > WARN_BYTES && !warned) {
      warned = true;
      orca.log(`board.get \uC751\uB2F5\uC774 ${bytes2} \uBC14\uC774\uD2B8\uB2E4. 1 MiB \uB97C \uB118\uC73C\uBA74 \uD328\uB110\uC774 \uBCF4\uB4DC\uB97C \uBABB \uBC1B\uB294\uB2E4`);
    }
    return view;
  });
  const pager = orca.panels.handle("board.page", async (input) => {
    const { group, offset } = input ?? {};
    if (typeof group !== "string" || !Number.isSafeInteger(offset) || offset < 0) {
      throw Object.assign(new Error("group \uC740 \uAE00, offset \uC740 0 \uC774\uC0C1 \uC815\uC218"), { code: "invalid_params" });
    }
    await load();
    return buildPage(board, group, offset);
  });
  const busy = busyWatch();
  const tick = async () => {
    if (running || stopped) return;
    running = true;
    let unlock = null;
    try {
      await load();
      await mkdir3(boardDir, { recursive: true });
      unlock = await tryLock(boardDir);
      if (unlock === null) {
        if (busy.busy(Date.now())) orca.log(`\uBCF4\uB4DC \uC7A0\uAE08\uC744 1\uBD84 \uB118\uAC8C \uC7A1\uC9C0 \uBABB\uD588\uB2E4: ${join3(boardDir, ".lock")}`);
        return;
      }
      busy.free();
      const disk = await refreshBoard(boardDir, board);
      if (stopped) return;
      const scan = await scanInbox(dir);
      const next = scan.files.reduce(ingest, disk);
      if (next !== disk) await saveBoard(boardDir, disk, next);
      const changed = next !== board;
      if (changed) {
        onAdded(Object.keys(next.diagrams).length - Object.keys(board.diagrams).length);
        await readRows();
        focus.added(Object.values(next.diagrams).filter((f) => !Object.hasOwn(board.diagrams, f.id)), next);
      }
      board = next;
      try {
        await scan.move();
      } catch (e) {
        orca.log(`inbox \uD30C\uC77C \uC62E\uAE30\uAE30 \uC2E4\uD328: ${String(e)}`);
      }
      const fresh = scan.rejected.filter((r) => !rejected.some((o) => o.name === r.name));
      if (fresh.length > 0) rejected = [...rejected, ...fresh].slice(-KEEP_REJECTED);
      if (!stopped && (changed || fresh.length > 0)) orca.panels.post("board.changed", null);
    } catch (e) {
      orca.log(`inbox \uCC98\uB9AC \uC2E4\uD328: ${String(e)}`);
    } finally {
      await unlock?.().catch((e) => orca.log(`\uBCF4\uB4DC \uC7A0\uAE08 \uD480\uAE30 \uC2E4\uD328(1\uBD84 \uB4A4 \uC800\uC808\uB85C \uD480\uB9B0\uB2E4): ${String(e)}`));
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), everyMs);
  return () => {
    stopped = true;
    clearInterval(timer);
    watch.dispose();
    handler.dispose();
    pager.dispose();
  };
}

// src/ensure.ts
function decide(hello2, version) {
  if (hello2 === null) return "start";
  if (hello2 === "other") return "busy";
  return hello2.version === version ? "use" : "replace";
}
async function ensure(port2, version, d, tries = 25) {
  const url = `http://127.0.0.1:${port2}/`;
  const step = decide(await d.hello(), version);
  if (step === "use") return { url };
  if (step === "busy") return { error: `\uD3EC\uD2B8 ${port2} \uB97C \uB2E4\uB978 \uD504\uB85C\uADF8\uB7A8\uC774 \uC4F0\uACE0 \uC788\uB2E4. CONCEPT_BOARD_PORT \uB85C \uB2E4\uB978 \uD3EC\uD2B8\uB97C \uACE0\uB978\uB2E4` };
  if (step === "replace") await d.quit();
  d.start();
  for (let i = 0; i < tries; i++) {
    await d.sleep(200);
    if (decide(await d.hello(), version) === "use") return { url };
  }
  return { error: `\uC6F9 \uBCF4\uB4DC \uC11C\uBC84\uAC00 \uB728\uC9C0 \uC54A\uC558\uB2E4(\uAE30\uB85D: ~/.orca-concept-board/web.log)` };
}

// src/server.ts
import { readFile as readFile4 } from "node:fs/promises";
import { createServer } from "node:http";
import { join as join6 } from "node:path";

// ../orca-plugin/src/lib/usage.ts
import { readdir as readdir3, readFile as readFile3 } from "node:fs/promises";
import { join as join4 } from "node:path";
var pad = (n) => String(n).padStart(2, "0");
var localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
var num = (v) => Number.isFinite(v) ? Math.max(0, v) : 0;
function summarize(day, records, saver) {
  const zero = () => ({ in: 0, out: 0, cacheRead: 0, cacheWrite: 0 });
  const u = {
    day,
    saver,
    total: 0,
    classify: { n: 0, in: 0 },
    skip: { n: 0, in: 0, saver: 0 },
    fallback: { n: 0, ...zero() },
    diagram: { n: 0, out: 0 },
    turn: { n: 0, ...zero() },
    tool: { sessions: 0, in: 0 }
  };
  const add = (t, r) => {
    t.in += num(r.in);
    t.out += num(r.out);
    t.cacheRead += num(r.cacheRead);
    t.cacheWrite += num(r.cacheWrite);
  };
  for (const x of records) {
    const r = x;
    if (r?.v !== 1) continue;
    if (r.kind === "classify") {
      u.classify.n += 1;
      u.classify.in += num(r.in);
    } else if (r.kind === "skip") {
      u.skip.n += 1;
      u.skip.in += num(r.in);
      if (r.reason === "saver") u.skip.saver += 1;
    } else if (r.kind === "fallback") {
      u.fallback.n += 1;
      add(u.fallback, r);
    } else if (r.kind === "diagram") {
      u.diagram.n += 1;
      u.diagram.out += num(r.out);
    } else if (r.kind === "turn") {
      u.turn.n += 1;
      add(u.turn, r);
    } else if (r.kind === "tool") {
      u.tool.sessions += 1;
      u.tool.in = Math.max(u.tool.in, num(r.in));
    }
  }
  const f = u.fallback;
  u.total = u.classify.in + f.in + f.out + f.cacheRead + f.cacheWrite + u.diagram.out;
  return u;
}
async function readUsage(dir, now) {
  const day = localDay(now);
  const names = await readdir3(join4(dir, day)).catch(() => []);
  const records = [];
  for (const name of names.filter((n) => n.endsWith(".json"))) {
    try {
      records.push(JSON.parse(await readFile3(join4(dir, day, name), "utf8")));
    } catch {
    }
  }
  let saver = null;
  try {
    const s = JSON.parse(await readFile3(join4(dir, "saver.json"), "utf8"));
    if (typeof s.saver === "boolean") saver = s.saver;
  } catch {
  }
  return summarize(day, records, saver);
}

// src/follow.ts
var text2 = (v) => typeof v === "string" && v.length > 0;
function readRecord(raw) {
  let o = null;
  try {
    o = JSON.parse(raw);
  } catch {
  }
  const r = o ?? {};
  if (!text2(r.session) || !text2(r.workspacePath) || !text2(r.at)) return null;
  if (r.why !== "focus" && r.why !== "prompt") return null;
  return { session: r.session, workspacePath: r.workspacePath, at: r.at, why: r.why };
}
var targetOf = (pin, rec) => pin ?? rec?.workspacePath ?? null;
function sessionsOf(diagrams) {
  const rows = /* @__PURE__ */ new Map();
  for (const f of diagrams) {
    const path = norm(f.workspacePath);
    const old = rows.get(path);
    if (!old || f.createdAt > old.last) rows.set(path, { path, name: f.session, last: f.createdAt });
  }
  return [...rows.values()].sort((a, b) => Date.parse(b.last) - Date.parse(a.last));
}
var Follow = class {
  pin = null;
  rec = null;
  target = null;
  raw = null;
  /** focus.json 의 글. 새 기록이면 true(고정 중이면 메인은 그대로). 같은 글 · 읽을 수 없는 글은 false. */
  read(raw) {
    if (raw === this.raw) return false;
    this.raw = raw;
    const r = readRecord(raw);
    if (r === null) return false;
    this.rec = r;
    this.target = targetOf(this.pin, r);
    return true;
  }
  /** 보드에서 세션을 고정하거나(경로) 풀면(null) 메인을 다시 정한다. */
  setPin(path) {
    this.pin = path === null ? null : norm(path);
    this.target = targetOf(this.pin, this.rec);
  }
  state() {
    return { pin: this.pin, follow: this.rec, target: this.target };
  }
};

// src/guard.ts
import { extname, join as join5, normalize, sep } from "node:path";
var TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8"
};
var inject = (html) => html.replace("</head>", '<link rel="icon" href="data:,"><link rel="stylesheet" href="./web.css"><script src="./shim.js"></script></head>');
var hostOk = (host, port2) => host === `127.0.0.1:${port2}` || host === `localhost:${port2}`;
function fileIn(panelDir, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const full = normalize(join5(panelDir, rel));
  const inside = normalize(panelDir + sep);
  return full.startsWith(inside) && full.length > inside.length ? full : null;
}
var REQUESTS = ["board.get", "board.page", "usage.get"];
var typeOf = (file) => TYPES[extname(file)] ?? null;

// src/server.ts
var APP = "concept-board";
var DEFAULT_PORT = 47615;
function webOrca(log2) {
  const handlers = /* @__PURE__ */ new Map();
  const listeners = /* @__PURE__ */ new Set();
  let onWorkspace = null;
  let rows = [];
  const orca = {
    log: log2,
    storage: { get: async () => null, delete: async () => {
    } },
    host: {
      call: async (method) => {
        if (method === "workspace.list") return { workspaces: rows };
        throw new Error(`\uC6F9 \uBCF4\uB4DC\uC5D0\uB294 \uC5C6\uB294 \uD638\uCD9C: ${method}`);
      }
    },
    events: {
      on: (_name, cb) => {
        onWorkspace = cb;
        return { dispose: () => onWorkspace = null };
      }
    },
    panels: {
      handle: (name, fn) => {
        handlers.set(name, fn);
        return { dispose: () => handlers.delete(name) };
      },
      post: (event, data) => listeners.forEach((l) => l(event, data))
    }
  };
  return {
    orca,
    request: async (name, input) => {
      const h = handlers.get(name);
      if (!h) throw Object.assign(new Error(`\uC5C6\uB294 \uC694\uCCAD: ${name}`), { code: "invalid_params" });
      return h(input);
    },
    listen: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    /** 메인으로 볼 작업공간을 Orca 의 포커스 알림처럼 넣는다. */
    focus: async (path) => {
      rows = path === null ? [] : [{ id: norm(path), name: "", project: null, path }];
      await onWorkspace?.({ context: { workspaceId: path === null ? null : norm(path) } });
    }
  };
}
var readBody = (req, max = 64 * 1024) => new Promise((ok, fail) => {
  let size = 0;
  const parts = [];
  req.on("data", (c) => {
    size += c.length;
    if (size > max) {
      fail(new Error("too large"));
      req.destroy();
    } else parts.push(c);
  });
  req.on("end", () => ok(Buffer.concat(parts).toString("utf8")));
  req.on("error", fail);
});
var json2 = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};
async function serve(o) {
  const web = webOrca(o.log);
  const stopBoard = startBoard(web.orca, o.inbox, o.boardDir, o.everyMs ?? 2e3);
  web.orca.panels.handle("usage.get", () => readUsage(o.usageDir, /* @__PURE__ */ new Date()));
  const follow = new Follow();
  const clients = /* @__PURE__ */ new Set();
  let bound = o.port;
  const send = (res, event, data) => res.write(`event: ${event}
data: ${JSON.stringify(data)}

`);
  const stopListen = web.listen((event, data) => clients.forEach((c) => send(c, event, data)));
  const update = async (change) => {
    const before = follow.target;
    if (!change()) return;
    if (follow.target !== before) await web.focus(follow.target);
    clients.forEach((c) => send(c, "follow", follow.state()));
  };
  const readFocus = async () => {
    const raw = await readFile4(o.focusFile, "utf8").catch(() => "");
    await update(() => follow.read(raw));
  };
  await readFocus();
  const poll = setInterval(() => void readFocus().catch((e) => o.log(`focus.json \uC77D\uAE30 \uC2E4\uD328: ${String(e)}`)), 1e3);
  const page = async () => inject(await readFile4(join6(o.panelDir, "index.html"), "utf8"));
  const server = createServer(async (req, res) => {
    try {
      if (!hostOk(req.headers.host, bound)) return json2(res, 403, { error: "host" });
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const route = `${req.method} ${url.pathname}`;
      if (route === "GET /api/hello") return json2(res, 200, { app: APP, version: o.version });
      if (route === "GET /api/events") {
        res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive" });
        res.write(": ok\n\n");
        clients.add(res);
        send(res, "follow", follow.state());
        idle.refresh();
        req.on("close", () => {
          clients.delete(res);
          idle.refresh();
        });
        return;
      }
      if (route === "GET /api/sessions") return json2(res, 200, { ...follow.state(), sessions: sessionsOf(Object.values((await loadBoard(o.boardDir)).diagrams)) });
      if (req.method === "POST") {
        if (!String(req.headers["content-type"]).startsWith("application/json")) return json2(res, 415, { error: "json only" });
        const body = JSON.parse(await readBody(req) || "{}");
        if (url.pathname === "/api/request") {
          if (!REQUESTS.includes(body.name)) return json2(res, 400, { error: `\uC5C6\uB294 \uC694\uCCAD: ${String(body.name)}` });
          try {
            return json2(res, 200, await web.request(body.name, body.input));
          } catch (e) {
            const code = e.code;
            return json2(res, code === "invalid_params" ? 400 : 500, { error: String(e.message ?? e) });
          }
        }
        if (url.pathname === "/api/pin") {
          if (body.path !== null && typeof body.path !== "string") return json2(res, 400, { error: "path \uB294 \uAE00 \uB610\uB294 null" });
          await update(() => (follow.setPin(body.path), true));
          return json2(res, 200, follow.state());
        }
        if (url.pathname === "/api/quit") {
          json2(res, 200, { ok: true });
          void close();
          return;
        }
      }
      if (req.method !== "GET") return json2(res, 405, { error: "method" });
      if (url.pathname === "/" || url.pathname === "/index.html") {
        res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": "no-store" });
        return res.end(await page());
      }
      const file = fileIn(o.panelDir, url.pathname);
      const type = file && typeOf(file);
      if (!file || !type) return json2(res, 404, { error: "not found" });
      const data = await readFile4(file).catch(() => null);
      if (data === null) return json2(res, 404, { error: "not found" });
      res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
      res.end(data);
    } catch (e) {
      o.log(`\uC694\uCCAD \uCC98\uB9AC \uC2E4\uD328 ${req.method} ${req.url}: ${String(e)}`);
      if (!res.headersSent) json2(res, 400, { error: "bad request" });
      else res.end();
    }
  });
  const idle = setTimeout(() => clients.size === 0 ? void close() : idle.refresh(), o.idleMs ?? 30 * 6e4);
  const keepAlive = setInterval(() => clients.forEach((c) => c.write(": ping\n\n")), 25e3);
  let done;
  const closed = new Promise((r) => done = r);
  let closing;
  const close = () => closing ??= (async () => {
    clearInterval(poll);
    clearInterval(keepAlive);
    clearTimeout(idle);
    stopListen();
    stopBoard();
    clients.forEach((c) => c.end());
    await new Promise((r) => server.close(() => r()));
    done();
  })();
  await new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(o.port, "127.0.0.1", () => {
      server.off("error", fail);
      ok();
    });
  }).catch((e) => {
    clearInterval(poll);
    clearInterval(keepAlive);
    clearTimeout(idle);
    stopListen();
    stopBoard();
    throw e;
  });
  bound = server.address().port;
  return { url: `http://127.0.0.1:${bound}/`, port: bound, close, closed };
}

// src/main.ts
var home = join7(homedir3(), ".orca-concept-board");
var port = Number(process.env.CONCEPT_BOARD_PORT) || DEFAULT_PORT;
var self = fileURLToPath(import.meta.url);
var log = (line) => void mkdir4(home, { recursive: true }).then(() => appendFile(join7(home, "web.log"), `${(/* @__PURE__ */ new Date()).toISOString()} ${line}
`)).catch(() => {
});
async function hello() {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/hello`, { signal: AbortSignal.timeout(1e3) });
    const b = await r.json();
    return b.app === APP && typeof b.version === "string" ? { version: b.version } : "other";
  } catch (e) {
    return e.name === "SyntaxError" ? "other" : null;
  }
}
var quit = () => fetch(`http://127.0.0.1:${port}/api/quit`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then(
  () => {
  },
  () => {
  }
);
async function main(cmd) {
  if (cmd === "serve") {
    try {
      const s = await serve({
        port,
        inbox: defaultInbox(),
        boardDir: defaultBoardDir(),
        focusFile: join7(home, "focus.json"),
        usageDir: join7(home, "usage"),
        panelDir: fileURLToPath(new URL("./panel/", import.meta.url)),
        version: "135b08e3f546",
        log
      });
      log(`\uC2DC\uC791 ${s.url} (\uD310 ${"135b08e3f546"})`);
      await s.closed;
      log("\uB05D");
      return 0;
    } catch (e) {
      if (e.code === "EADDRINUSE") return 0;
      log(`\uC2DC\uC791 \uC2E4\uD328: ${String(e)}`);
      return 1;
    }
  }
  if (cmd === "ensure") {
    const r = await ensure(port, "135b08e3f546", {
      hello,
      quit,
      start: () => spawn(process.execPath, [self, "serve"], { detached: true, stdio: "ignore", windowsHide: true }).unref(),
      sleep: (ms) => new Promise((r2) => setTimeout(r2, ms))
    });
    if ("error" in r) {
      process.stderr.write(r.error + "\n");
      return 1;
    }
    process.stdout.write(r.url + "\n");
    return 0;
  }
  if (cmd === "stop") {
    await quit();
    return 0;
  }
  process.stderr.write("\uC4F0\uB294 \uBC95: node server.mjs ensure | serve | stop\n");
  return 2;
}
process.exitCode = await main(process.argv[2]);
