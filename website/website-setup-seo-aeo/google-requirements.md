# Google's requirements, with sources

Each section cites the Google Search Central page it comes from. Check the page when in doubt; Google updates them. Sections 1-4 are the **Launch** tier, 5-8 the **Complete** tier, 9 the **Manual** checks.

## 1. A page can be indexed at all
Source: [Search technical requirements](https://developers.google.com/search/docs/essentials/technical)

- Googlebot is not blocked: no login, not disallowed in robots.txt, no other blocking.
- The page answers **HTTP 200**. Error pages are not indexed. Missing pages must answer a real **404** (a "page not found" page with status 200 is a soft 404).
- The text is in an indexable file type and follows the spam policies.
- To keep a page out, use `noindex` **and let Google crawl it**. A robots.txt block alone can leave the URL listed in results.

## 2. robots.txt, robots meta and snippet controls
Sources: [Robots meta tag and X-Robots-Tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag), [robots.txt intro](https://developers.google.com/search/docs/crawling-indexing/robots/intro)

- Production robots.txt lets crawlers in and names the sitemap with an absolute URL (`Sitemap: https://example.com/sitemap.xml`, any line, several allowed). Disallow only private paths (`/admin`, `/api/`). Never block CSS, JS or images: Google needs them to render.
- Rules are found only when a URL is crawled. A URL disallowed in robots.txt never shows Google its `noindex`.
- **Staging:** every page `<meta name="robots" content="noindex, nofollow">` plus the header `X-Robots-Tag: noindex, nofollow`, robots.txt allowing crawling and with no `Sitemap:` line. Static files get the header from `_headers`; **responses made by Worker code** (`/api/*`, `/media/*` videos and images) do not pass through `_headers`, so the Worker adds the header itself whenever it is not the production copy (an `ENVIRONMENT` var set at the top level and again under `env.production`). Production never carries either.
- **Keeping a page out:** `noindex` in its built HTML and leave it crawlable (sign-in, account and thank-you pages). Disallow in robots.txt only paths never meant for search (`/api/`, `/admin`).
- `nosnippet` removes the text snippet **and** stops the content being used as direct input for AI Overviews and AI Mode. `max-snippet:[n]` limits both. `max-image-preview:large` and `max-video-preview:-1` allow large previews. `data-nosnippet` works on `span`, `div` and `section`; add it when an element is first inserted, never toggle it later with JavaScript.
- Conflicting rules: the more restrictive one wins.
- Removing a `noindex` with JavaScript may not work (Google can skip rendering a noindex page). If a page should be indexed, its built HTML must not contain `noindex`.

**Content Signals (not Google):** a `Content-Signal` line under `User-agent: *` states the owner's terms for `search`, `ai-input` (grounding and answers) and `ai-train` (`yes`/`no` each), per the Content Signals Policy that Cloudflare publishes ([managed robots.txt](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/)). It is a stated preference, not enforcement; Cloudflare's AI Crawl Control enforces. Ask the owner about `ai-train`; recommend `search=yes, ai-input=yes`. See `templates/robots.txt`.

## 3. Titles, descriptions, canonicals, social tags
Sources: [Title links](https://developers.google.com/search/docs/appearance/title-link), [Snippets](https://developers.google.com/search/docs/appearance/snippet), [JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [Canonicalization](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)

- Every page: a unique, descriptive `<title>` (no hard length limit; long ones are truncated), site name at the start or end after a separator, no keyword stuffing, the main visible title as the first `<h1>`.
- Every page: a unique meta description summarising that page.
- Exactly **one** `<link rel="canonical">`, absolute, the production URL of the page itself, the same form (trailing slash or not) as the sitemap and internal links. Built from the configured site address, never from the current host.
- `<html lang>`, a viewport meta tag, real `<a href>` links, History API routes (no `#` routes).
- Open Graph and X tags (`og:title`, `og:description`, `og:url` = canonical, `og:type`, `og:image` absolute 1200×630, `twitter:card`). Not a Google ranking input, but every share preview and many AI agents read them. Render them into the static HTML: social crawlers do not run JavaScript.

## 4. Pages that render reliably
Source: [JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)

- Pre-render (static HTML at build time). Google renders JavaScript, but later and not always; most other crawlers and AI agents never run it.
- **One URL form.** Choose trailing slash or not, and make the built files, canonicals, sitemap and links agree. On Cloudflare Workers with `html_handling: auto-trailing-slash`, `about.html` serves `/about` and `about/index.html` serves `/about/` (the other form redirects). `audit-site.mjs --live` fails if a sitemap URL redirects.
- **Web components:** "When Google renders a page, it flattens the shadow DOM and light DOM content", and it "can only see content that's visible in the rendered HTML." Check rendered HTML with the URL Inspection tool or the Rich Results Test. See `widgets.md`.
- Fingerprinted file names for long-cached assets (Google's renderer may ignore cache headers).
- Images as `<img src>` (Google does not index CSS background images), lazy loading only below the fold.

## 5. Structured data: general rules
Source: [General structured data guidelines](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)

- JSON-LD (recommended). Test with the [Rich Results Test](https://search.google.com/test/rich-results) and URL Inspection.
- Mark up only content visible on the page; never misleading or irrelevant markup. Use the most specific type. Include every **required** property or the item is not eligible; add the recommended ones that apply.
- Put the markup on the page it describes. Images in markup must be crawlable and relevant. Connect items with `@id`. Mark up all items of a type that the page shows.
- Violations can cost rich results (a manual action) but not ranking. Valid markup guarantees nothing.
- **Structured data is not required for AI features** and there is no special AI schema ([AI optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)). Use it for rich results and clarity.

## 6. The markup every business site carries (Complete tier)
Sources: [Organization](https://developers.google.com/search/docs/appearance/structured-data/organization), [Local business](https://developers.google.com/search/docs/appearance/structured-data/local-business), [Article](https://developers.google.com/search/docs/appearance/structured-data/article), [Breadcrumb](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb), [Site names](https://developers.google.com/search/docs/appearance/site-names)

| Where | Type | Properties |
|---|---|---|
| Home page (or one About page) | `Organization`, or the most specific `LocalBusiness` subtype for a business with a location | No required Organization properties; add all that apply: `name`, `alternateName`, `legalName`, `url`, `logo` (≥112×112, crawlable), `sameAs` (profiles), `address`, `telephone` (with country code), `email`, `contactPoint`, `description`, `foundingDate`. LocalBusiness **requires** `name` and `address`; recommends `geo` (≥5 decimals), `openingHoursSpecification`, `telephone`, `url`, `priceRange` (<100 chars). No reviews of the business itself |
| Home page | `WebSite` | `name`, `alternateName`, `url` (the site name Google shows) |
| Every article or post | `Article` / `BlogPosting` | No required properties; recommended `headline`, `author` (each author separately, `Person` with `name` and `url`), `datePublished` and `dateModified` (ISO 8601 with time zone), `image` (several, ≥50,000 pixels, 16×9, 4×3, 1×1) |
| Pages below the top level | `BreadcrumbList` | Matches a visible breadcrumb trail |
| Pages with a video | `VideoObject` | See `video.md` |

Templates: `templates/organization.jsonld.json`.

## 7. Sitemaps (Launch: a sitemap; Complete: video entries)
Source: [Build a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [Video sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/video-sitemaps)

- UTF-8, absolute URLs, canonical HTML URLs only (no noindex pages, redirects, or `.md` twins). At most 50,000 URLs or 50 MB per file; above that, split and list them in a sitemap index (`sitemap-index.xml`).
- `<lastmod>` only when it is the real last change (Google ignores inaccurate ones), taken from the page's own dates, never the build time (`build-seo-files.mjs` does this and omits it otherwise); `priority` and `changefreq` are ignored.
- At the site root, named in robots.txt and submitted in Search Console. Generated from the built pages so it always matches them.
- Video entries: see `video.md`.

## 8. Images and content quality (Complete tier)
Sources: [Image SEO](https://developers.google.com/search/docs/appearance/google-images), [AI optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [Helpful content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)

- `alt` text that describes the image (empty `alt` only for decoration), descriptive file names, `srcset` with a `src` fallback, images near the text they illustrate, supported formats (JPEG, PNG, WebP, AVIF, SVG, GIF, BMP).
- Content: non-commodity, first-hand, organised with headings and paragraphs; one main heading; main content easy to tell apart from navigation (semantic `<main>`, `<header>`, `<nav>`, `<footer>`). No pages mass-produced to rank (scaled content abuse), such as one near-identical page per suburb.
- Health, legal and financial topics: a visible author or reviewer with real credentials, a bio page, sources. Service pages explain the service in the business's own words; there is no rich result for them, so markup there is optional.
- Google says **not** to bother with: llms.txt or AI text files for Google, chunking content, rewriting "for AI", inauthentic mentions. (Other AI agents do read llms.txt and Markdown; see `machine-readable.md`.)

## 9. Accounts and settings (Manual)
Sources: [Search Console](https://search.google.com/search-console), [AI optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)

- **Google Search Console:** verify the domain (DNS TXT record), submit the sitemap, check URL Inspection on key pages, make sure the site is **included in Search generative AI features** (a Search Console setting), and watch the **Generative AI performance report**.
- **Bing Webmaster Tools:** verify and submit the sitemap (Bing's index feeds ChatGPT search and Microsoft Copilot).
- **Google Business Profile** for a local business: the same name, address and phone as the site.
- **Cloudflare:** check the zone's defaults first. Cloudflare can block AI crawlers by default and can prepend its own "managed robots.txt" to the site's; turn the managed robots.txt off (the site serves its own) and set AI Crawl Control on purpose. AI Crawl Control, Bot Fight Mode and WAF rules must let the crawlers the owner chose fetch the site (search: Googlebot, Bingbot; AI answers: OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot). Training crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended) are the owner's choice; Google-Extended does not affect Google Search.
- After launch: re-run `audit-site.mjs --live` after each release.
