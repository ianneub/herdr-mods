// open-links: Cmd-click on a file path in a terminal opens it in VS Code, at its
// :line:column when it has one, through ~/bin/herdr-open (the same script as
// Cmd+Shift+E). A file on another Herdr machine (a server) opens over Remote-SSH;
// Herdr has no opener for those at all.
//
// Left to Herdr's usual opener (the Mac's default app): local folders, and files
// VS Code isn't for (pictures, PDFs, media, archives, office documents, web pages).
// URLs aren't handled here.

import { exec, home } from "herdr";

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

export async function handleLink({ link, source }) {
  if (link.kind !== "file") return "pass";
  const remote = source.machine;
  const path = remote ? join(source.cwd, rawPath(link.raw) ?? "") : link.path;
  if (!path) return "pass";
  if (!remote) {
    if (VIEWER.test(path)) return "pass";
    const dir = await exec("/bin/test", ["-d", path]).catch(() => null);
    if (dir?.code === 0) return "pass";
  }
  const args = ["code", "--file", path,
    ...(link.line ? ["--line", String(link.line)] : []),
    ...(link.line && link.column ? ["--column", String(link.column)] : []),
    ...(remote ? ["--machine", remote] : [])];
  exec(`${home()}/bin/herdr-open`, args).catch(() => {});
  return "handled";
}
