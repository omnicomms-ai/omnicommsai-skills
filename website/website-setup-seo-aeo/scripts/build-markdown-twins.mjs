#!/usr/bin/env node
// Writes a plain-Markdown twin of every built page, at the page's own URL plus ".md":
//   /                 -> /index.md
//   /about            -> /about.md        (from about.html or about/index.html)
//   /blog/my-post     -> /blog/my-post.md
// and points each HTML page at its twin with <link rel="alternate" type="text/markdown">.
// It also adds `_headers` rules so twins are served as text/markdown with a canonical Link header back
// to the HTML page (so search engines treat the HTML as the one to index).
//
// Usage: node build-markdown-twins.mjs <built-site-dir> --site https://example.com
// Run after the static build, before deploying. No dependencies. Idempotent.
//
// The twin is made from the page's <main> (falling back to <body> without header, nav and footer), so
// navigation, cookie banners and scripts are left out. Front matter carries the title, description and
// canonical URL.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { join, relative } from "node:path";

import { fileURLToPath } from "node:url";

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
const args = process.argv.slice(2);
let root = args.find((a) => !a.startsWith("--")) ?? "dist";
let SITE = (args.includes("--site") ? args[args.indexOf("--site") + 1] ?? "" : "").replace(/\/+$/, "");
if (isMain && !SITE) {
  console.error("Usage: node build-markdown-twins.mjs <built-site-dir> --site https://example.com");
  process.exit(2);
}

const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

function pages(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) pages(path, out);
    else if (name.endsWith(".html")) out.push(path);
  }
  return out;
}

/** The page's URL path, without a trailing slash ("/" for the home page). */
function urlPath(file) {
  const rel = relative(root, file).replace(/\\/g, "/").replace(/\.html$/, "");
  if (rel === "index") return "/";
  return "/" + rel.replace(/\/index$/, "");
}

/** The twin's path: the page URL plus ".md"; the home page's is /index.md. */
export function twinPath(path) {
  return path === "/" ? "/index.md" : `${path}.md`;
}

const attr = (tag, name) => (new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag) ?? [])[2] ?? (new RegExp(`\\s${name}\\s*=\\s*'([^']*)'`, "i").exec(tag) ?? [])[1] ?? "";

/** Absolute URL for a link or image, resolved the way a browser resolves it on this page. */
function absolute(href, pagePath) {
  if (!href) return "";
  try {
    return new URL(href, (SITE || "https://site.invalid") + pagePath).toString().replace("https://site.invalid", "");
  } catch {
    return href;
  }
}

/**
 * Removes every element whose opening tag matches `open` (a regex on the whole opening tag), with
 * everything inside it, counting nested tags of the same name so the right closing tag is found.
 */
export function removeElements(html, open) {
  let out = "";
  let i = 0;
  const tagRe = /<([a-zA-Z][\w-]*)\b[^>]*>/g;
  for (;;) {
    tagRe.lastIndex = i;
    let m;
    while ((m = tagRe.exec(html)) && !open.test(m[0]));
    if (!m) return out + html.slice(i);
    out += html.slice(i, m.index);
    const name = m[1].toLowerCase();
    if (/\/>$/.test(m[0]) || /^(img|br|hr|input|meta|link|source|area|wbr)$/.test(name)) {
      i = m.index + m[0].length;
      continue;
    }
    const scan = new RegExp(`<(/?)${name}\\b[^>]*>`, "gi");
    scan.lastIndex = m.index + m[0].length;
    let depth = 1;
    let s;
    while (depth && (s = scan.exec(html))) depth += s[1] ? -1 : 1;
    i = s ? scan.lastIndex : html.length;
  }
}

/**
 * The part of the page that is content: <main> (else <body>), without the site's chrome: header,
 * nav, footer and aside elements, ARIA landmarks for the same (banner, navigation, contentinfo,
 * complementary), hidden elements, and anything marked `data-md-skip`. Pages with semantic HTML
 * (one <main>, chrome in <header>/<nav>/<footer>) give clean twins; mark anything else to leave out
 * with `data-md-skip`.
 */
function contentHtml(html) {
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html);
  let s = main ? main[1] : (/<body[^>]*>([\s\S]*?)<\/body>/i.exec(html) ?? [, html])[1];
  s = removeElements(s, /^<(script|style|svg|noscript|template|iframe|form|button|select|dialog)\b/i);
  s = removeElements(s, /^<(header|nav|footer|aside)\b/i);
  s = removeElements(s, /\srole=["'](banner|navigation|contentinfo|complementary|dialog|alertdialog)["']|\saria-hidden=["']true["']|\shidden(\s|=|>)|\sdata-md-skip\b/i);
  return s;
}

/** A small HTML-to-Markdown converter for content pages: headings, paragraphs, lists, links, emphasis, code, quotes, images, tables. */
export function contentOf(html) {
  return contentHtml(html);
}

export function htmlToMarkdown(html, pagePath = "/") {
  let s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|noscript|template|iframe|form|button|select|dialog)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(input|meta|link)[^>]*>/gi, "");

  // Code blocks first, so their contents are not reformatted.
  const blocks = [];
  s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
    blocks.push("```\n" + decode(inner.replace(/<[^>]+>/g, "")).replace(/\n+$/, "") + "\n```");
    return `\n\n@@BLOCK${blocks.length - 1}@@\n\n`;
  });

  // Tables: header row, separator, rows.
  s = s.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, inner) => {
    const rows = [...inner.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) =>
      [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => decode(c[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().replace(/\|/g, "\\|")),
    );
    if (!rows.length) return "";
    const width = Math.max(...rows.map((r) => r.length));
    const line = (r) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? "").join(" | ")} |`;
    return `\n\n${line(rows[0])}\n|${" --- |".repeat(width)}\n${rows.slice(1).map(line).join("\n")}\n\n`;
  });

  s = s
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const alt = attr(tag, "alt");
      const src = absolute(attr(tag, "src"), pagePath);
      return alt && src ? `![${alt}](${src})` : "";
    })
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, a, inner) => {
      const text = inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      const href = attr(`<a ${a}>`, "href");
      if (!text) return "";
      if (!href || href.startsWith("#") || /^javascript:/i.test(href)) return text;
      return `[${text}](${absolute(href, pagePath)})`;
    })
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, inner) => `\n\n${"#".repeat(Number(n))} ${inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()}\n\n`)
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, t) => (t.trim() ? `**${t.trim()}**` : ""))
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, t) => (t.trim() ? `*${t.trim()}*` : ""))
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, t) => "`" + t.replace(/<[^>]+>/g, "") + "`")
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => "\n\n" + t.replace(/<[^>]+>/g, "").trim().split(/\n+/).map((l) => `> ${l.trim()}`).join("\n") + "\n\n")
    .replace(/<hr[^>]*>/gi, "\n\n---\n\n")
    .replace(/<br\s*\/?>/gi, "  \n");

  // Lists, innermost first, so nesting becomes indentation.
  for (let guard = 0; guard < 10 && /<(ul|ol)\b/i.test(s); guard++) {
    s = s.replace(/<(ul|ol)\b[^>]*>((?:(?!<(?:ul|ol)\b)[\s\S])*?)<\/\1>/gi, (_, kind, inner) => {
      let n = 0;
      const items = [...inner.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].filter((m) => m[1].replace(/<[^>]+>/g, "").trim()).map((m) => {
        const text = m[1].replace(/<(?!\/?(ul|ol)\b)[^>]+>/g, "").trim();
        const [first, ...rest] = text.split("\n");
        const marker = kind.toLowerCase() === "ol" ? `${++n}.` : "-";
        return `${marker} ${first.trim()}${rest.length ? "\n" + rest.map((l) => (l.trim() ? `   ${l}` : "")).join("\n") : ""}`;
      });
      return `\n\n${items.join("\n")}\n\n`;
    });
  }

  s = s
    .replace(/<\/(p|div|section|article|header|footer|aside|figure|figcaption|details|summary|dd|dt|li)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  s = decode(s)
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/g, (m) => (m === "  " ? m : "")).replace(/^[ \t]+(?![-\d*>|`])/g, ""))
    .join("\n")
    .replace(/[ \t]{3,}/g, " ")
    // Links side by side in the HTML (button rows, nav-like rows) get a separator.
    .replace(/\]\(([^)\s]+)\)(?=!?\[)/g, "]($1) · ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return s.replace(/@@BLOCK(\d+)@@/g, (_, i) => blocks[Number(i)]);
}

const yaml = (v) => JSON.stringify(v ?? "");

export function run(dir, site) {
root = dir;
SITE = site.replace(/\/+$/, "");
let written = 0;
let skipped = 0;
for (const file of pages(root)) {
  const html = readFileSync(file, "utf8");
  const path = urlPath(file);
  // Pages kept out of search (noindex) get no twin, except the 404 page's recovery twin.
  const isNotFound = /(^|\/)404\.html$/.test(file);
  if (!isNotFound && /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html)) {
    skipped++;
    continue;
  }
  const title = decode((/<title[^>]*>([^<]*)<\/title>/i.exec(html) ?? [, ""])[1]).trim();
  const description = decode((/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html) ?? [, ""])[1]).trim();
  const canonical = (/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i.exec(html) ?? [, SITE + (path === "/" ? "/" : path)])[1];
  const body = htmlToMarkdown(contentHtml(html), path);
  const twin = isNotFound ? "/404.md" : twinPath(path);
  const front = isNotFound
    ? `---\ntitle: ${yaml(title || "Page not found")}\n---\n\n`
    : `---\ntitle: ${yaml(title)}\ndescription: ${yaml(description)}\ncanonical: ${yaml(canonical)}\n---\n\n`;
  const recovery = isNotFound ? `\n\n## Find what you were looking for\n\n- [Home](${SITE}/) ([Markdown](${SITE}/index.md))\n- [Every page](${SITE}/sitemap.xml)\n- [Site summary for agents](${SITE}/llms.txt)\n` : "";
  writeFileSync(join(root, twin), front + body + recovery + "\n");
  written++;

  // Point the HTML page at its twin.
  if (!isNotFound) {
    const tag = `<link rel="alternate" type="text/markdown" href="${twin}">`;
    if (!html.includes('type="text/markdown"')) writeFileSync(file, html.replace(/<\/head>/i, `${tag}</head>`));
  }
}

// Serve twins as Markdown, with a canonical Link header pointing at the HTML page. `:splat` is the
// matched path ("blog/my-post" for /blog/my-post.md). Every matching rule applies, so the home twin
// (/index.md, which would otherwise point at /index) detaches that header; its front matter carries
// the canonical. Check both with `curl -I` after deploying (see SKILL.md).
const headersFile = join(root, "_headers");
const existing = existsSync(headersFile) ? readFileSync(headersFile, "utf8") : "";
if (!existing.includes("/*.md")) {
  appendFileSync(
    headersFile,
    `${existing && !existing.endsWith("\n") ? "\n" : ""}/*.md\n  Content-Type: text/markdown; charset=utf-8\n  Link: <${SITE}/:splat>; rel="canonical"\n/index.md\n  ! Link\n/404.md\n  ! Link\n`,
  );
}

console.log(`Markdown twins: ${written} written, ${skipped} noindex pages skipped`);
return { written, skipped };
}

if (isMain) run(root, SITE);
