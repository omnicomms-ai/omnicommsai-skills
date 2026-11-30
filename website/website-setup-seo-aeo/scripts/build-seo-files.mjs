#!/usr/bin/env node
// Writes sitemap.xml (with a <video:video> entry for every VideoObject a page carries), llms.txt and
// llms-full.txt into a built static site, from the pre-rendered pages themselves, so they always list
// exactly the pages the site has.
//
// Usage:
//   node build-seo-files.mjs <built-site-dir> --site https://example.com --name "Business Name" \
//        [--summary "One-sentence summary"] [--facts facts.txt] [--sections sections.json]
//
// --facts: a text file, one fact per line (address, licences, phone, hours), listed in llms.txt.
// --sections: JSON array of [heading, pathPrefix] pairs to group llms.txt, e.g.
//   [["Services", "/services/"], ["Blog", "/blog/"], ["Guides", "/lp/"]]; everything else goes under "Pages".
// Run after the build and after build-markdown-twins.mjs (llms.txt links to the .md twins).
// Skips 404 pages, pages marked noindex, and a /demo/ folder.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const root = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--")) ?? "dist";
const SITE = (opt("--site") ?? "").replace(/\/+$/, "");
const NAME = opt("--name") ?? "";
if (!SITE || !NAME) {
  console.error('Usage: node build-seo-files.mjs <built-site-dir> --site https://example.com --name "Business Name" [--summary ..] [--facts file] [--sections file]');
  process.exit(2);
}
const SUMMARY = opt("--summary") ?? "";
const FACTS = opt("--facts") ? readFileSync(opt("--facts"), "utf8").split("\n").map((l) => l.trim()).filter(Boolean) : [];
const SECTIONS = opt("--sections") ? JSON.parse(readFileSync(opt("--sections"), "utf8")) : [];

const decode = (s) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

function files(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) files(p, out);
    else if (n.endsWith(".html")) out.push(p);
  }
  return out;
}
function urlPath(file) {
  const rel = relative(root, file).replace(/\\/g, "/").replace(/\.html$/, "");
  return rel === "index" ? "/" : "/" + rel.replace(/\/index$/, "");
}

/** Every VideoObject in a page's JSON-LD (top level, arrays, @graph). */
export function videoObjectsIn(html) {
  const out = [];
  const visit = (n) => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== "object") return;
    const t = n["@type"];
    if (t === "VideoObject" || (Array.isArray(t) && t.includes("VideoObject"))) out.push(n);
    if (n["@graph"]) visit(n["@graph"]);
  };
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const text of [m[1].trim(), decode(m[1].trim())]) {
      try {
        visit(JSON.parse(text));
        break;
      } catch {
        // try once more with entities decoded, then skip
      }
    }
  }
  return out;
}

const isoSeconds = (d) => {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(String(d ?? ""));
  return m && (m[1] || m[2] || m[3]) ? Math.round(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) : undefined;
};

/** A <video:video> block, or "" when the VideoObject lacks what a video sitemap requires. */
export function videoEntry(v) {
  const s = (x) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
  const thumb = s(Array.isArray(v.thumbnailUrl) ? v.thumbnailUrl[0] : v.thumbnailUrl);
  const title = s(v.name);
  const description = s(v.description) ?? title;
  const player = s(v.embedUrl);
  const content = s(v.contentUrl);
  if (!thumb || !title || !(player || content)) return "";
  const secs = isoSeconds(v.duration);
  return `<video:video>${[
    `<video:thumbnail_loc>${xml(thumb)}</video:thumbnail_loc>`,
    `<video:title>${xml(title.slice(0, 100))}</video:title>`,
    `<video:description>${xml(description.slice(0, 2048))}</video:description>`,
    content && `<video:content_loc>${xml(content)}</video:content_loc>`,
    player && `<video:player_loc>${xml(player)}</video:player_loc>`,
    secs && secs <= 28800 && `<video:duration>${secs}</video:duration>`,
    s(v.uploadDate) && `<video:publication_date>${xml(s(v.uploadDate))}</video:publication_date>`,
  ]
    .filter(Boolean)
    .join("")}</video:video>`;
}

function mainText(html) {
  const main = (/<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html) ?? /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html) ?? [, ""])[1];
  return decode(
    main
      .replace(/<(script|style|svg|noscript|template|header|nav|footer|aside)[\s\S]*?<\/\1>/gi, "")
      .replace(/<h1[^>]*>/gi, "\n\n# ")
      .replace(/<h2[^>]*>/gi, "\n\n## ")
      .replace(/<h3[^>]*>/gi, "\n\n### ")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<(p|div|section|article|br|tr)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * The page's real last change, from its own metadata (article:modified_time, then dateModified in its
 * JSON-LD, then article:published_time / datePublished), or "" to leave <lastmod> out. Never the file's
 * time: on CI every file is new, and Google ignores a lastmod that is not the real last change.
 */
function lastModified(html) {
  const metaTime = (p) => (new RegExp(`<meta[^>]+property=["']${p}["'][^>]+content=["']([^"']+)["']`, "i").exec(html) ?? [])[1];
  const ld = (k) => (new RegExp(`"${k}"\s*:\s*"([^"]+)"`).exec(html) ?? [])[1];
  const v = metaTime("article:modified_time") ?? ld("dateModified") ?? metaTime("article:published_time") ?? ld("datePublished") ?? "";
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? v : "";
}

const pages = files(root)
  .filter((f) => !/(^|\/)404\.html$/.test(f) && !relative(root, f).startsWith("demo/"))
  .map((file) => {
    const html = readFileSync(file, "utf8");
    if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html)) return null;
    const path = urlPath(file);
    return {
      path,
      url: SITE + (path === "/" ? "/" : path),
      twin: existsSync(join(root, path === "/" ? "index.md" : `${path.slice(1)}.md`)) ? SITE + (path === "/" ? "/index.md" : `${path}.md`) : null,
      title: decode((/<title[^>]*>([^<]*)<\/title>/i.exec(html) ?? [, ""])[1]).trim(),
      description: decode((/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html) ?? [, ""])[1]).trim(),
      modified: lastModified(html),
      html,
    };
  })
  .filter(Boolean)
  .sort((a, b) => a.url.localeCompare(b.url));

// sitemap.xml
let videos = 0;
const sitemap =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n' +
  pages
    .map((p) => {
      const seen = new Set();
      const entries = videoObjectsIn(p.html)
        .filter((v) => {
          const k = v.embedUrl || v.contentUrl || v.name;
          return !seen.has(k) && seen.add(k);
        })
        .map(videoEntry)
        .filter(Boolean);
      videos += entries.length;
      return `  <url><loc>${xml(p.url)}</loc>${p.modified ? `<lastmod>${xml(p.modified)}</lastmod>` : ""}${entries.join("")}</url>`;
    })
    .join("\n") +
  "\n</urlset>\n";
writeFileSync(join(root, "sitemap.xml"), sitemap);

// llms.txt (llmstxt.org): H1, summary, facts, then sections of links (to the .md twins when present)
const shortTitle = (t) => t.replace(new RegExp(`\\s*[|·–-]\\s*${NAME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i"), "").trim();
const link = (p) => `- [${shortTitle(p.title) || p.path}](${p.twin ?? p.url})${p.description ? `: ${p.description}` : ""}`;
const used = new Set();
let llms = `# ${NAME}\n\n${SUMMARY ? `> ${SUMMARY}\n\n` : ""}${FACTS.map((f) => `- ${f}`).join("\n")}${FACTS.length ? "\n" : ""}`;
for (const [heading, prefix] of [...SECTIONS, ["Pages", ""]]) {
  const items = pages.filter((p) => !used.has(p.url) && p.path.startsWith(prefix));
  if (!items.length) continue;
  items.forEach((p) => used.add(p.url));
  llms += `\n## ${heading}\n\n${items.map(link).join("\n")}\n`;
}
llms += `\n## Optional\n\n- [Full text of every page](${SITE}/llms-full.txt)\n- [Sitemap](${SITE}/sitemap.xml)\n`;
writeFileSync(join(root, "llms.txt"), llms);

// llms-full.txt
const full = `# ${NAME}: full text\n\n${SUMMARY ? `> ${SUMMARY}\n\n` : ""}${FACTS.map((f) => `- ${f}`).join("\n")}\n\n` + pages.map((p) => `---\n\nURL: ${p.url}\nTitle: ${shortTitle(p.title)}\n${p.description ? `Description: ${p.description}\n` : ""}\n${mainText(p.html)}\n`).join("\n");
writeFileSync(join(root, "llms-full.txt"), full);

console.log(`sitemap.xml: ${pages.length} pages, ${videos} videos; llms.txt; llms-full.txt (${Math.round(full.length / 1024)} KB)`);
