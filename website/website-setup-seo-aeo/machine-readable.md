# Machine-readable files for AI agents

Google says it does not use these, and they neither help nor harm Google Search ([AI optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)). They exist for **other AI agents and tools** (assistants that browse, coding agents, agent frameworks) that would rather read Markdown and JSON than HTML. Tell the owner exactly that.

| File | Tier | Status of the standard |
|---|---|---|
| `<url>.md` for every page | **Launch** | Convention from llms.txt ([llmstxt.org](https://llmstxt.org/)) |
| `/llms.txt` | Complete | Proposal ([llmstxt.org](https://llmstxt.org/)), widely used |
| `/llms-full.txt` | Complete | Common convention, not part of the llms.txt proposal |
| `/404.md` | Complete | Convention: the Markdown recovery page |
| `/sitemap.xml` or `/sitemap-index.xml` | Launch | Sitemaps protocol (see `google-requirements.md` §7) |
| `robots.txt` `Content-Signal` | Complete | Content Signals Policy (Cloudflare) |
| `/openapi.json` | When it applies | OpenAPI 3.x |
| `/.well-known/api-catalog` | When it applies | IETF **RFC 9727** (published standard) |
| `/.well-known/ai-catalog.json` | When it applies | AI Catalog **v0.9, release candidate** (Linux Foundation working group with MCP and A2A) |
| MCP server card | When it applies | MCP **SEP-2127**, merged October 2026. Found through the AI catalog, not a fixed well-known address |

## Markdown twins: every page at `<url>.md` (Launch)

Every indexable page has a plain-Markdown version at its own URL plus `.md`, so an agent reading the sitemap can fetch Markdown instead of HTML:

| Page | Twin |
|---|---|
| `/` | `/index.md` |
| `/about` | `/about.md` |
| `/blog/my-post` | `/blog/my-post.md` |
| 404 page | `/404.md` (recovery links: home, sitemap, llms.txt) |

- Built from the page's content after the static build: `node scripts/build-markdown-twins.mjs <built-dir> --site https://<domain>`. It keeps headings, paragraphs, lists, links (absolute), images (alt text), tables and code, and leaves out navigation, header, footer, sidebars, forms, scripts and hidden elements. Front matter: `title`, `description`, `canonical`.
- **Semantic HTML makes clean twins.** One `<main>`, site chrome in `<header>`, `<nav>`, `<footer>`, `<aside>`. Mark anything else to leave out (a top bar, a cookie banner) with `data-md-skip`.
- Each HTML page links its twin: `<link rel="alternate" type="text/markdown" href="/about.md">` (the script adds it).
- Served as `Content-Type: text/markdown; charset=utf-8`, with `Link: <https://<domain>/about>; rel="canonical"` so search engines index the HTML, not the copy. The script appends these `_headers` rules (Cloudflare static assets; one splat rule covers every twin, `:splat` is the matched path). `/index.md` and `/404.md` drop that header (the splat would point them at `/index` and `/404`); their canonical is in the front matter. After deploying, check: `curl -sI https://<domain>/about.md` shows both headers (`audit-site.mjs --live` does).
- Twins are **not** listed in the sitemap (canonical HTML only). llms.txt links to them.
- Noindex pages get no twin.

## llms.txt and llms-full.txt (Complete)

`/llms.txt` per [llmstxt.org](https://llmstxt.org/): an `# H1` with the site or business name (the only required part), a `> blockquote` summary, optional paragraphs (key facts: what the business does, where, licences, contact), then `## H2` sections whose items are `- [Name](url): note` links. Link to the **`.md` twins**. Generate it from the built pages so it never goes stale, grouped by section (services, guides, blog, tools, company).

`/llms-full.txt`: the same pages' full text in one file, for agents that want everything at once. Generate it at build time.

## OpenAPI, API catalog, AI catalog, MCP server card (When it applies)

Only when the site or business actually offers these. A brochure site offers none of them; do not publish empty or invented ones.

**`/openapi.json`**: an OpenAPI 3.x description of a public API the business offers.

**`/.well-known/api-catalog`** ([RFC 9727](https://www.rfc-editor.org/rfc/rfc9727.html)): served as `application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"` (a Linkset, RFC 9264). `GET` returns the catalog; `HEAD` returns a `Link` header with `rel="api-catalog"`. It must link to the API endpoints and should link to their descriptions: `service-desc` (the OpenAPI file), `service-doc` (human docs), `status`. HTTPS only; review it for internal APIs before publishing. Template: `templates/api-catalog.json`.

**`/.well-known/ai-catalog.json`** ([AI Catalog spec](https://github.com/Agent-Card/ai-catalog), v0.9 release candidate): media type `application/ai-catalog+json`. Required: `specVersion` (`"0.9"`) and `entries`; each entry has `identifier`, `type` (the artifact's media type) and exactly one of `url` or `data`. Add a `host` object to reach the "Discoverable" level. It lists the business's agent-facing things, for example an MCP server card (`application/mcp-server-card+json`) or an A2A agent card (`application/a2a-agent-card+json`). Template: `templates/ai-catalog.json`. Re-check the spec before publishing: it is a release candidate.

**MCP server card** (MCP SEP-2127): describes an MCP server (name, version, transport endpoint, capabilities, tools). Per the MCP maintainers, the card is deliberately **not** at a generic well-known address; the AI catalog points to it, and the recommended location is next to the MCP endpoint (`https://<host>/mcp/server-card`). Older guides show `/.well-known/mcp`, `/.well-known/mcp.json` or `/.well-known/mcp/server-card.json` from the earlier draft (SEP-1649); keep a redirect only if something already uses one. A business using OmniCommsAI publishes OmniCommsAI's server card or agent card in its AI catalog, rather than building its own server.

## What to tell the owner

- Markdown twins, llms.txt and the catalogs help **other AI agents** read the site. Google's AI Overviews and AI Mode use normal Search, so for Google the work is the rest of this skill.
- The catalogs apply only if the business offers an API, an MCP server or an agent. OmniCommsAI provides the agent and MCP side; this site lists them.
