// Marks a built site as the STAGING copy, kept out of search results. Run on staging builds only
// (templates/deploy.yml does), never on the production build.
//
// - adds <meta name="robots" content="noindex, nofollow"> to every HTML page;
// - adds an `X-Robots-Tag: noindex, nofollow` header for every file (PDFs, images, .md twins too);
// - writes a robots.txt that ALLOWS crawling and names no sitemap. Search engines only see a noindex
//   on pages they may crawl: a `Disallow: /` would hide it, and a URL can still be listed from links.
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2] ?? "apps/web/dist";
const TAG = '<meta name="robots" content="noindex, nofollow">';
let pages = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith(".html")) {
      const html = readFileSync(path, "utf8");
      if (!html.includes(TAG)) writeFileSync(path, html.replace(/<head([^>]*)>/i, `<head$1>${TAG}`));
      pages++;
    }
  }
}

walk(root);
const headers = join(root, "_headers");
const rule = "/*\n  X-Robots-Tag: noindex, nofollow\n";
const existing = existsSync(headers) ? readFileSync(headers, "utf8") : "";
if (!existing.includes("X-Robots-Tag: noindex")) appendFileSync(headers, (existing && !existing.endsWith("\n") ? "\n" : "") + rule);
writeFileSync(join(root, "robots.txt"), "# Staging copy: every page is noindex. Crawling stays allowed so search engines can see that.\nUser-agent: *\nAllow: /\n");
console.log(`staging: noindex on ${pages} pages, X-Robots-Tag header, robots.txt allows crawling (no sitemap)`);
