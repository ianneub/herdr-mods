// open-links: Cmd-click on a file path in a terminal opens it in VS Code, at its
// :line:column when it has one, through ~/bin/herdr-open (the same script as
// Cmd+Shift+E). A file on another Herdr machine (a server) opens over Remote-SSH;
// Herdr has no opener for those at all.
//
// Left to Herdr's usual opener (the Mac's default app): local folders, and files
// VS Code isn't for (pictures, PDFs, media, archives, office documents, web pages).
// URLs aren't handled here.

import { exec, home, terminalRows } from "herdr";

const VIEWER = /\.(png|jpe?g|gif|webp|heic|tiff?|bmp|ico|icns|svg|pdf|mp[34]|m4[av]|mov|avi|mkv|webm|wav|aiff?|flac|ogg|zip|t?gz|tgz|bz2|xz|7z|rar|dmg|pkg|app|docx?|xlsx?|pptx?|key|pages|numbers|html?)$/i;

// The path from the clicked text: a file: URI or a plain path, without its
// :line[:column], :line-line or #L anchor (Herdr reports those as line/column).
function rawPath(raw) {
  let p = raw.trim();
  if (/^file:/i.test(p)) {
    try { return decodeURIComponent(new URL(p).pathname); } catch { return null; }
  }
  p = p.replace(/#L\d+(-L?\d+)?$/, "").replace(/:\d+(-\d+)?(:\d+)?$/, "");
  return p || null;
}

function join(dir, p) {
  if (p.startsWith("/") || p === "~" || p.startsWith("~/")) return p;
  if (!dir) return null;
  return `${dir.replace(/\/+$/, "")}/${p.replace(/^\.\//, "")}`;
}

// Claude Code and other TUIs break long lines with real newlines, so Herdr's
// detection stops at the end of the row: "…/Quarterly Report" for a path that
// goes on with "(final draft).pdf" on the next line. When a local path
// doesn't exist and the clicked text ends its line, look for that line in the
// terminal and try it joined with the start of the next line(s), keeping the
// longest one that is a real file or folder.
const MAX_ROWS = 1024;

function rowText(row) {
  return row.cells.map((c) => (c.text === "" ? " " : c.text)).join("");
}

// The terminal's last rows as logical lines (soft-wrapped rows joined).
function recentLines(terminal) {
  const first = terminalRows(terminal, 0, 1);
  if (!first) return [];
  const total = first.total;
  const lines = [];
  let cur = "";
  for (let from = Math.max(0, total - MAX_ROWS); from < total; from += 128) {
    const chunk = terminalRows(terminal, from, Math.min(128, total - from));
    if (!chunk) break;
    for (const row of chunk.rows) {
      cur += rowText(row);
      if (!row.wrapped) { lines.push(cur); cur = ""; }
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function absolute(p, cwd) {
  if (p === "~" || p.startsWith("~/")) return home() + p.slice(1);
  return join(cwd, p);
}

async function firstExisting(paths) {
  if (!paths.length) return null;
  const r = await exec("/bin/sh",
    ["-c", 'for p; do [ -e "$p" ] && { printf "%s" "$p"; exit 0; }; done; exit 1', "sh", ...paths])
    .catch(() => null);
  return r?.code === 0 && r.stdout ? r.stdout : null;
}

async function unwrap(raw, source) {
  const text = raw.trim();
  if (!text || !source.terminal) return null;
  const lines = recentLines(source.terminal);
  for (let i = lines.length - 2; i >= 0; i--) {
    if (!lines[i].trimEnd().endsWith(text)) continue;
    // A break at a space dropped that space; a long word broken mid-way didn't.
    const next = [lines[i + 1], lines[i + 2]].filter((l) => l !== undefined).map((l) => l.trim());
    const tails = new Set();
    for (const sep of [" ", ""]) {
      for (let n = 1; n <= next[0].length; n++) tails.add(sep + next[0].slice(0, n));
      if (next[1]) for (const sep2 of [" ", ""])
        for (let n = 1; n <= next[1].length; n++) tails.add(sep + next[0] + sep2 + next[1].slice(0, n));
    }
    const cands = [...tails].map((t) => absolute(text + t, source.cwd)).filter(Boolean);
    cands.sort((a, b) => b.length - a.length);
    const found = await firstExisting(cands);
    if (found) return found;
  }
  return null;
}

export async function handleLink({ link, source }) {
  if (link.kind !== "file") return "pass";
  const remote = source.machine;
  let path = remote ? join(source.cwd, rawPath(link.raw) ?? "") : link.path;
  let line = link.line, column = link.column;
  if (!remote && !path) {
    // Herdr couldn't resolve it: maybe the path was cut at a line break.
    path = await unwrap(link.raw, source);
    if (!path) return "pass";
    line = column = undefined;
    // Herdr's opener has the cut path, so open this one ourselves.
    const dir = await exec("/bin/test", ["-d", path]).catch(() => null);
    if (VIEWER.test(path) || dir?.code === 0) {
      exec("/usr/bin/open", [path]).catch(() => {});
      return "handled";
    }
  }
  if (!path) return "pass";
  if (!remote) {
    if (VIEWER.test(path)) return "pass";
    const dir = await exec("/bin/test", ["-d", path]).catch(() => null);
    if (dir?.code === 0) return "pass";
  }
  const args = ["code", "--file", path,
    ...(line ? ["--line", String(line)] : []),
    ...(line && column ? ["--column", String(column)] : []),
    ...(remote ? ["--machine", remote] : [])];
  exec(`${home()}/bin/herdr-open`, args).catch(() => {});
  return "handled";
}
