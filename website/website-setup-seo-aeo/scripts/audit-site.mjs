#!/usr/bin/env node
// Audits a built static site against the website-setup-seo-aeo standard and prints a scorecard:
//   Launch    must pass before the site goes live (exit code 1 if any fails)
//   Complete  the rest of a "fully completed" site
//   When it applies  only for sites that offer an API or agent tools
//   Manual    things only a person (or a live check) can confirm
//
// Usage:
//   node audit-site.mjs <built-site-dir> --site https://example.com [--live https://example.com]
//        [--staging https://<staging address>] [--json]
// Audit the PRODUCTION-form build (before any staging noindex step): on a staging build every page is
// noindex and most checks would pass trivially.
// --live checks the deployed production site: robots.txt, a real 404, the home page not noindex, the
// .md twin headers, and that sitemap URLs answer 200 without redirecting.
// --staging checks the staging copy: noindex header and meta, and robots.txt still allowing crawling.
// No dependencies (Node 18+).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const root = args.find((a, i) => !a.startsWith("--") && !String(args[i - 1]).startsWith("--")) ?? "dist";
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const SITE = (opt("--site") ?? "").replace(/\/+$/, "");
const LIVE = (opt("--live") ?? "").replace(/\/+$/, "");
const STAGING = (opt("--staging") ?? "").replace(/\/+$/, "");
if (!SITE) {
  console.error("Usage: node audit-site.mjs <built-site-dir> --site https://example.com [--live https://example.com] [--json]");
  process.exit(2);
}
if (!existsSync(root)) {
  console.error(`No built site at ${root}. Build first.`);
  process.exit(2);
}

const read = (p) => (p && existsSync(join(root, p)) && statSync(join(root, p)).isFile() ? readFileSync(join(root, p), "utf8") : null);
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

function htmlFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) htmlFiles(path, out);
    else if (name.endsWith(".html")) out.push(path);
  }
  return out;
}
function urlPath(file) {
  const rel = relative(root, file).replace(/\\/g, "/").replace(/\.html$/, "");
  if (rel === "index") return "/";
  return "/" + rel.replace(/\/index$/, "");
}
const twinPath = (p) => (p === "/" ? "/index.md" : `${p}.md`);
const meta = (html, name) => decode((new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']*)["']`, "i").exec(html) ?? new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${name}["']`, "i").exec(html) ?? [])[1] ?? "").trim();

function jsonLd(html) {
  const items = [];
  let broken = 0;
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const visit = (n) => {
        if (Array.isArray(n)) return n.forEach(visit);
        if (!n || typeof n !== "object") return;
        if (n["@type"]) items.push(n);
        if (n["@graph"]) visit(n["@graph"]);
      };
      visit(JSON.parse(m[1]));
    } catch {
      broken++;
    }
  }
  return { items, broken };
}
const types = (n) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]]).map(String);
const isType = (n, re) => types(n).some((t) => re.test(t));

// ---------------------------------------------------------------- collect pages

const pages = htmlFiles(root)
  .filter((f) => !/(^|\/)404\.html$/.test(f))
  .map((file) => {
    const html = readFileSync(file, "utf8");
    const path = urlPath(file);
    const robots = meta(html, "robots");
    return {
      file,
      path,
      html,
      noindex: /noindex/i.test(robots),
      title: decode((/<title[^>]*>([^<]*)<\/title>/i.exec(html) ?? [, ""])[1]).trim(),
      description: meta(html, "description"),
      canonicals: [...html.matchAll(/<link[^>]+rel=["']canonical["'][^>]*>/gi)].map((m) => (/href=["']([^"']+)["']/i.exec(m[0]) ?? [, ""])[1]),
      lang: (/<html[^>]+lang=["']([^"']+)["']/i.exec(html) ?? [, ""])[1],
      viewport: /<meta[^>]+name=["']viewport["']/i.test(html),
      h1: (html.match(/<h1[\s>]/gi) ?? []).length,
      ogType: meta(html, "og:type"),
      ogImage: meta(html, "og:image"),
      ogTitle: meta(html, "og:title"),
      mdLink: /<link[^>]+rel=["']alternate["'][^>]+type=["']text\/markdown["']/i.test(html) || /<link[^>]+type=["']text\/markdown["'][^>]+rel=["']alternate["']/i.test(html),
      ld: jsonLd(html),
      imgs: [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]),
      hasVideo: /<video[\s>]|<iframe[^>]+(youtube|vimeo|player\.)|<[a-z]+-video[\s>]|<omnicommsai-video[\s>]/i.test(html),
    };
  });
const indexable = pages.filter((p) => !p.noindex);
const home = pages.find((p) => p.path === "/");

// ---------------------------------------------------------------- checks

const results = [];
/** tier: launch | complete | applies | manual; ok: true | false | null (not checked) */
function check(tier, id, label, ok, detail = "", fix = "") {
  results.push({ tier, id, label, ok, detail, fix });
}
const list = (arr, n = 5) => (arr.length ? `${arr.slice(0, n).join(", ")}${arr.length > n ? ` and ${arr.length - n} more` : ""}` : "");

// Launch: crawlable and indexable
const robots = read("robots.txt");
const blocksAll = robots ? /User-agent:\s*\*[\s\S]*?^Disallow:\s*\/\s*$/im.test(robots) : false;
check("launch", "robots", "robots.txt exists and lets crawlers in", Boolean(robots) && !blocksAll, !robots ? "missing" : blocksAll ? "Disallow: / for all crawlers (a staging build?)" : "", "Write robots.txt that allows crawling and names the sitemap (templates/robots.txt).");
check("launch", "robots-sitemap", "robots.txt names the sitemap with an absolute URL", Boolean(robots && /^Sitemap:\s*https?:\/\//im.test(robots)), "", "Add `Sitemap: https://<domain>/sitemap.xml`.");

const sitemap = read("sitemap.xml") ?? read("sitemap-index.xml");
const sitemapUrls = sitemap ? [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decode(m[1])) : [];
let allSitemapUrls = sitemapUrls;
if (sitemap && /<sitemapindex/i.test(sitemap)) {
  allSitemapUrls = sitemapUrls.flatMap((u) => {
    const local = read(u.replace(SITE, "").replace(/^\//, ""));
    return local ? [...local.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decode(m[1])) : [];
  });
}
const expected = indexable.map((p) => SITE + (p.path === "/" ? "/" : p.path));
const missingFromSitemap = expected.filter((u) => !allSitemapUrls.some((s) => s.replace(/\/$/, "") === u.replace(/\/$/, "")));
const noindexInSitemap = pages.filter((p) => p.noindex).map((p) => SITE + p.path).filter((u) => allSitemapUrls.includes(u));
check("launch", "sitemap", "sitemap lists every indexable page, and only those", Boolean(sitemap) && !missingFromSitemap.length && !noindexInSitemap.length, !sitemap ? "missing" : [missingFromSitemap.length && `missing: ${list(missingFromSitemap)}`, noindexInSitemap.length && `noindex pages listed: ${list(noindexInSitemap)}`].filter(Boolean).join("; "), "Generate sitemap.xml from the built pages after the build.");
check("launch", "sitemap-absolute", "sitemap URLs are absolute and on the site's own domain", Boolean(sitemap) && allSitemapUrls.every((u) => u.startsWith(SITE + "/") || u === SITE), list(allSitemapUrls.filter((u) => !u.startsWith(SITE))), "Use the production domain in every <loc>.");

check("launch", "404", "a 404 page exists (served with status 404)", existsSync(join(root, "404.html")), "", "Build 404.html; serve it with a 404 status (Workers: not_found_handling: 404-page).");

// Launch: every page's head
const noTitle = indexable.filter((p) => !p.title).map((p) => p.path);
const dupTitles = [...new Set(indexable.filter((p, i, a) => p.title && a.findIndex((q) => q.title === p.title) !== i).map((p) => p.title))];
check("launch", "titles", "every page has a unique <title>", !noTitle.length && !dupTitles.length, [noTitle.length && `missing on ${list(noTitle)}`, dupTitles.length && `duplicated: ${list(dupTitles.map((t) => `"${t}"`), 3)}`].filter(Boolean).join("; "), "One descriptive title per page; site name at the end.");
const noDesc = indexable.filter((p) => !p.description).map((p) => p.path);
const dupDesc = [...new Set(indexable.filter((p, i, a) => p.description && a.findIndex((q) => q.description === p.description) !== i).map((p) => p.path))];
check("launch", "descriptions", "every page has a unique meta description", !noDesc.length && !dupDesc.length, [noDesc.length && `missing on ${list(noDesc)}`, dupDesc.length && `duplicated on ${list(dupDesc)}`].filter(Boolean).join("; "), "Write a one- or two-sentence summary per page.");
const badCanon = indexable
  .filter((p) => p.canonicals.length !== 1 || !p.canonicals[0].startsWith(SITE) || p.canonicals[0].replace(/\/$/, "") !== (SITE + (p.path === "/" ? "" : p.path)).replace(/\/$/, ""))
  .map((p) => `${p.path}${p.canonicals.length !== 1 ? ` (${p.canonicals.length} canonicals)` : ` → ${p.canonicals[0]}`}`);
check("launch", "canonical", "one self-referencing absolute canonical per page", !badCanon.length, list(badCanon), "One <link rel=canonical> with the production URL of the page itself.");
check("launch", "lang-viewport", "every page has <html lang> and a viewport", indexable.every((p) => p.lang && p.viewport), list(indexable.filter((p) => !p.lang || !p.viewport).map((p) => p.path)), "");
check("launch", "h1", "every page has exactly one <h1>", indexable.every((p) => p.h1 === 1), list(indexable.filter((p) => p.h1 !== 1).map((p) => `${p.path} (${p.h1})`)), "One main heading per page; the rest h2/h3.");
const leaks = indexable.filter((p) => /workers\.dev|localhost|127\.0\.0\.1|\.pages\.dev/.test([...p.canonicals, p.ogImage].join(" ") + p.html.slice(0, 4000))).map((p) => p.path);
check("launch", "no-staging-urls", "no staging or local addresses in canonicals, social tags or the sitemap", !leaks.length && !allSitemapUrls.some((u) => /workers\.dev|localhost/.test(u)), list(leaks), "Build URLs from the production site address, never from the current host.");
const noOg = indexable.filter((p) => !p.ogTitle || !/^https?:\/\//.test(p.ogImage)).map((p) => p.path);
check("launch", "social", "Open Graph title and an absolute og:image on every page", !noOg.length, list(noOg), "Add og:title, og:description, og:image (1200×630, absolute URL).");

// Launch: Markdown twins (every page readable as plain Markdown at its URL + .md)
const noTwin = indexable.filter((p) => !existsSync(join(root, twinPath(p.path).slice(1)))).map((p) => twinPath(p.path));
check("launch", "md-twins", "every indexable page has a Markdown twin at <url>.md", !noTwin.length, noTwin.length ? `${noTwin.length} missing, e.g. ${list(noTwin, 3)}` : "", "Run scripts/build-markdown-twins.mjs after the build.");
const noMdLink = indexable.filter((p) => !p.mdLink).map((p) => p.path);
check("launch", "md-link", 'every page links its twin (<link rel="alternate" type="text/markdown">)', !noMdLink.length, noMdLink.length ? `${noMdLink.length} pages` : "", "build-markdown-twins.mjs adds it.");
const headers = read("_headers") ?? "";
check("launch", "md-headers", "twins are served as text/markdown with a canonical Link header", /\/\*\.md[\s\S]*?Content-Type:\s*text\/markdown[\s\S]*?rel="canonical"/i.test(headers), "", "build-markdown-twins.mjs appends the _headers rules.");

// Launch: structured data that is present must be valid
const broken = pages.filter((p) => p.ld.broken).map((p) => p.path);
check("launch", "jsonld-parses", "every JSON-LD block parses", !broken.length, list(broken), "Fix the JSON (a stray quote or a trailing comma).");
const videoProblems = [];
for (const p of pages) {
  const vids = p.ld.items.filter((n) => isType(n, /^VideoObject$/));
  const keys = vids.map((v) => v.embedUrl || v.contentUrl || v.name).filter(Boolean);
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
  if (dup.length) videoProblems.push(`${p.path}: the same video is described ${keys.filter((k) => k === dup[0]).length} times (${dup[0]})`);
  for (const v of vids) {
    const missing = ["name", "thumbnailUrl", "uploadDate"].filter((k) => !v[k] || (Array.isArray(v[k]) && !v[k].length));
    if (missing.length) videoProblems.push(`${p.path}: no ${missing.join(", ")}`);
    for (const c of [].concat(v.hasPart ?? [])) {
      if (typeof c.url === "string" && c.url.includes("#")) videoProblems.push(`${p.path}: Clip "${c.name}" links with a # fragment`);
      if (typeof c.url === "string") {
        try {
          const u = new URL(c.url);
          if (u.pathname.replace(/\/$/, "") !== (p.path === "/" ? "" : p.path) || !u.search) videoProblems.push(`${p.path}: Clip "${c.name}" must link to this page's own path plus ?t= (got ${c.url})`);
        } catch {
          videoProblems.push(`${p.path}: Clip "${c.name}" url is not absolute`);
        }
      }
      if (typeof c.startOffset !== "number") videoProblems.push(`${p.path}: Clip "${c.name}" has no numeric startOffset`);
    }
  }
}
check("launch", "video-required", "every VideoObject has name, thumbnailUrl and uploadDate, appears once, and its Clips link to the page's own path with ?t=", !videoProblems.length, list(videoProblems, 4), "See video.md: required fields, or no markup at all.");

// Complete
check("complete", "llms", "llms.txt (H1 and a summary blockquote) and llms-full.txt", Boolean(read("llms.txt") && /^# .+/m.test(read("llms.txt")) && /^> .+/m.test(read("llms.txt")) && read("llms-full.txt")), [!read("llms.txt") && "no llms.txt", read("llms.txt") && !/^> /m.test(read("llms.txt")) && "llms.txt has no > summary", !read("llms-full.txt") && "no llms-full.txt"].filter(Boolean).join("; "), "Generate both after the build (machine-readable.md).");
check("complete", "404-md", "a Markdown recovery page at /404.md", existsSync(join(root, "404.md")), "", "build-markdown-twins.mjs writes it from 404.html.");
check("complete", "content-signal", "robots.txt states Content Signals (search, ai-input, ai-train)", Boolean(robots && /^Content-Signal:/im.test(robots)), "", "Add `Content-Signal: search=yes, ai-input=yes, ai-train=<owner's choice>` under User-agent: *.");
const homeLd = home?.ld.items ?? [];
check("complete", "org", "the home page describes the business (Organization or the most specific LocalBusiness type)", homeLd.some((n) => isType(n, /Organization|Business|Corporation|Store|Service|Agency|Office|Practice|Restaurant|Dentist|Physician|Attorney|Broker/) && n.name), "", "templates/organization.jsonld.json.");
check("complete", "website-ld", "WebSite markup on the home page (the site name Google shows)", homeLd.some((n) => isType(n, /^WebSite$/)), "", "Add WebSite with name, alternateName and url.");
const articleNoLd = indexable.filter((p) => p.ogType === "article" && !p.ld.items.some((n) => isType(n, /Article|BlogPosting|NewsArticle/))).map((p) => p.path);
check("complete", "article", "every article page has Article/BlogPosting markup", !articleNoLd.length, list(articleNoLd), "headline, author (Person with url), datePublished, dateModified, image.");
const deep = indexable.filter((p) => p.path.split("/").length > 2 && !p.ld.items.some((n) => isType(n, /^BreadcrumbList$/))).map((p) => p.path);
check("complete", "breadcrumbs", "pages below the top level have BreadcrumbList markup", !deep.length, deep.length ? `${deep.length} pages, e.g. ${list(deep, 3)}` : "", "Match a visible breadcrumb trail.");
const noAlt = indexable.filter((p) => p.imgs.some((t) => !/\salt=/.test(t))).map((p) => p.path);
check("complete", "img-alt", "every <img> has alt text (empty alt only for decoration)", !noAlt.length, list(noAlt), "");
const videoNoLd = indexable.filter((p) => p.hasVideo && !p.ld.items.some((n) => isType(n, /^VideoObject$/))).map((p) => p.path);
check("complete", "video-prerendered", "pages with a video carry a VideoObject in the built HTML (not only added by JavaScript)", !videoNoLd.length, list(videoNoLd), "Pre-render it (video.md, 'Widgets').");
const videoPages = indexable.filter((p) => p.ld.items.some((n) => isType(n, /^VideoObject$/))).map((p) => SITE + p.path);
const vidSitemap = [sitemap, ...(sitemap && /<sitemapindex/i.test(sitemap) ? sitemapUrls.map((u) => read(u.replace(SITE, "").replace(/^\//, ""))) : [])].filter(Boolean).join("\n");
check("complete", "video-sitemap", "each page with a VideoObject has a <video:video> sitemap entry", !videoPages.length || /<video:video>/.test(vidSitemap), "", "Generate entries from the pages' VideoObjects.");
check("complete", "favicon", "a favicon link", Boolean(home && /<link[^>]+rel=["'][^"']*icon/i.test(home.html)), "", "48×48 multiple, crawlable.");

// When it applies
const applies = (path, label, fix) => check("applies", path, label, existsSync(join(root, path)) ? true : null, existsSync(join(root, path)) ? "" : "not present (fine unless the site offers this)", fix);
applies(".well-known/ai-catalog.json", "AI catalog (/.well-known/ai-catalog.json) listing agent-facing surfaces", "Only with an MCP server, agent, API or similar (machine-readable.md).");
applies(".well-known/api-catalog", "API catalog (RFC 9727) at /.well-known/api-catalog", "Only if the site offers a public API.");
applies("openapi.json", "OpenAPI description at /openapi.json", "Only if the site offers a public API.");

// Manual
for (const [id, label] of [
  ["gsc", "Google Search Console: domain verified, sitemap submitted, 'Search generative AI features' not excluded"],
  ["bing", "Bing Webmaster Tools: site verified, sitemap submitted (feeds ChatGPT search and Copilot)"],
  ["gbp", "Google Business Profile claimed, same name, address and phone as the site (local businesses)"],
  ["crawlers", "Cloudflare: AI Crawl Control / bot settings let the search and AI-answer crawlers the owner chose fetch the site"],
  ["staging", "Staging is noindex (meta tag and X-Robots-Tag header) and crawlable, so the noindex is seen"],
  ["rich-results", "Rich Results Test passes on one page of each kind (home, article, video page)"],
]) check("manual", id, label, null);

// ---------------------------------------------------------------- live checks

if (LIVE) {
  const get = async (path, init = {}) => {
    try {
      return await fetch(LIVE + path, { redirect: "manual", ...init });
    } catch (e) {
      return { status: 0, headers: new Headers(), text: async () => String(e) };
    }
  };
  const r404 = await get(`/this-page-does-not-exist-${Date.now()}`);
  check("launch", "live-404", "live: an unknown address returns status 404", r404.status === 404, `got ${r404.status}`, "");
  const rRobots = await get("/robots.txt");
  const robotsText = rRobots.status === 200 ? await rRobots.text() : "";
  check("launch", "live-robots", "live: robots.txt is served and lets crawlers in", rRobots.status === 200 && !/User-agent:\s*\*[\s\S]*?^Disallow:\s*\/\s*$/im.test(robotsText), `status ${rRobots.status}`, "");
  const rHome = await get("/");
  const xrt = rHome.headers.get("x-robots-tag") ?? "";
  check("launch", "live-indexable", "live: the home page is not noindex (header or meta)", rHome.status === 200 && !/noindex/i.test(xrt) && !/<meta[^>]+robots[^>]+noindex/i.test(await rHome.text()), xrt ? `X-Robots-Tag: ${xrt}` : `status ${rHome.status}`, "Production must not carry staging's noindex.");
  const sample = indexable.find((p) => p.path !== "/") ?? home;
  if (sample) {
    const rMd = await get(twinPath(sample.path));
    const ct = rMd.headers.get("content-type") ?? "";
    const link = rMd.headers.get("link") ?? "";
    check("launch", "live-md", `live: ${twinPath(sample.path)} is served as text/markdown with a canonical Link header`, rMd.status === 200 && /text\/markdown/.test(ct) && /rel="?canonical/.test(link), `status ${rMd.status}, content-type "${ct}", link "${link}"`, "Check the _headers rules were deployed.");
  }
}

if (LIVE && allSitemapUrls.length) {
  // Every sitemap URL must answer 200 itself, not redirect (a trailing-slash mismatch redirects silently).
  const sample = allSitemapUrls.slice(0, 25);
  const bad = [];
  for (const u of sample) {
    try {
      const r = await fetch(u.replace(SITE, LIVE), { redirect: "manual" });
      if (r.status !== 200) bad.push(`${u.replace(SITE, "") || "/"} (${r.status})`);
    } catch (e) {
      bad.push(`${u} (${e})`);
    }
  }
  check("launch", "live-urls", `live: sitemap URLs answer 200 without redirecting (${sample.length} checked)`, !bad.length, list(bad), "Make canonicals, the sitemap and links use the URL form the host serves (trailing slash or not).");
}

if (STAGING) {
  // Staging must be kept out of search AND crawlable, so the noindex is seen.
  const res = async (path) => {
    try {
      return await fetch(STAGING + path, { redirect: "manual" });
    } catch {
      return null;
    }
  };
  const home = await res("/");
  const homeHtml = home ? await home.text() : "";
  check("launch", "staging-noindex", "staging: pages carry noindex (X-Robots-Tag header and meta tag)", Boolean(home && /noindex/i.test(home.headers.get("x-robots-tag") ?? "") && /<meta[^>]+robots[^>]+noindex/i.test(homeHtml)), home ? `X-Robots-Tag "${home.headers.get("x-robots-tag") ?? ""}"` : "unreachable", "Run the staging noindex step (website-setup) on staging builds; Worker responses add the header too.");
  const rb = await res("/robots.txt");
  const rbText = rb && rb.status === 200 ? await rb.text() : "";
  check("launch", "staging-crawlable", "staging: robots.txt allows crawling (so the noindex is seen) and names no sitemap", Boolean(rbText) && !/^Disallow:\s*\/\s*$/im.test(rbText) && !/^Sitemap:/im.test(rbText), rbText ? "" : "no robots.txt", "");
}

// ---------------------------------------------------------------- report

const TIERS = [
  ["launch", "Launch (must pass before going live)"],
  ["complete", "Complete (the rest of a fully completed site)"],
  ["applies", "When it applies"],
  ["manual", "Manual checks (a person confirms)"],
];
if (args.includes("--json")) {
  console.log(JSON.stringify({ site: SITE, pages: pages.length, indexable: indexable.length, results }, null, 2));
} else {
  const mark = (r) => (r.ok === true ? "✅" : r.ok === false ? "❌" : "⬜");
  let out = `# Website SEO/AEO scorecard: ${SITE}\n\n${pages.length} pages built, ${indexable.length} indexable.\n`;
  for (const [tier, title] of TIERS) {
    const rs = results.filter((r) => r.tier === tier);
    if (!rs.length) continue;
    const passed = rs.filter((r) => r.ok === true).length;
    out += `\n## ${title}: ${passed}/${rs.length}\n\n`;
    for (const r of rs) out += `- ${mark(r)} ${r.label}${r.detail ? `: ${r.detail}` : ""}${r.ok === false && r.fix ? `\n  Fix: ${r.fix}` : ""}\n`;
  }
  console.log(out);
}
process.exit(results.some((r) => r.tier === "launch" && r.ok === false) ? 1 : 0);
