# Site structure and conventions

## Stack

| Piece | Choice | Why |
|---|---|---|
| Package manager | pnpm workspace | One repo, shared packages |
| Build | Vite 5 + React 18 + TypeScript | Fast, standard |
| Pre-rendering | `vite-react-ssg` | Every route becomes a static HTML file, so pages load fast and search engines read them |
| Styling | Tailwind 3 with a shared preset of theme tokens | A new brand is a new set of tokens, not new components |
| Routing | `react-router-dom` 6, routes listed in one file | The pre-renderer reads the same list |
| Tests | Vitest + jsdom + Testing Library; Playwright for screenshots and PDFs | |
| Hosting | Cloudflare Workers with static assets | Free tier covers a small business site |
| Content | TypeScript objects for structured pages, Markdown files for articles | The owner's copy is reviewable in plain files |

Pin versions that work together, and install them by major version so a plain install does not pull newer majors: `vite@5`, `react@18`, `react-dom@18`, `react-router-dom@6`, `tailwindcss@3`, `vitest@2`, `jsdom@25`, `@vitejs/plugin-react-swc@3`, `vite-react-ssg@0.9`, and `wrangler@4` and `@cloudflare/workers-types` as dev dependencies. Run `npx playwright install chromium` once for screenshots and PDFs. Vitest 2 goes with Vite 5; a newer major of one without the other breaks the test run.

## Layout

```
<repo>/
  apps/web/                  this business's site
    src/
      site.config.ts         every business fact: name, address, phones, license numbers,
                             social links, apply/booking URLs, publishable keys, disclosures
      routes.tsx             every page's path and component, one list
      content/               all copy: structured objects and markdown
      <theme>/               layout, header, footer, page components, CSS
      assets/                images the business owns or generated
    public/                  files served as-is: fonts, PDFs, _redirects, _headers, robots.txt
  packages/                  brand-free, reusable on the next client's site unchanged
    ui/                      Button, Container, Tailwind preset with theme tokens
    compliance/              Footer and disclosure block driven by a config object
    lead-forms/              form with consent checkbox, validation, honeypot
    integrations/            leads adapter (CRM), UTM attribution
    tracking/                analytics pixel wrapper
    landing/                 landing page + thank-you page driven by a content object
  worker/
    src/index.ts             routes /api/* to handlers, everything else to static assets
    schema.sql               database tables
  scripts/                   build helpers (static preview server, screenshots, PDF builds)
  wrangler.jsonc             Cloudflare config
  COPY_REVIEW.md             every drafted piece of copy and its status
  README.md                  how to run, test, build, deploy
```

Root scripts every site has: `dev`, `build`, `preview` (serves the built output the way the host will), `test`, `typecheck`, `deploy:check` (`pnpm build && wrangler deploy --dry-run`), `deploy`.

## The default page set

| Page | Path | Notes |
|---|---|---|
| Home | `/` | Hero, what the business does, proof, call to action |
| Services or products index | `/services` (a mortgage site uses `/loans`) | One card per offering, grouped by category |
| One page per offering | `/services/<slug>` (`/loans/<slug>`) | Generated from a content object, not hand-built |
| About | `/about` | The owner's own photos and story |
| Reviews | `/reviews` | Real reviews only, with their source |
| Blog index and posts | `/blog`, `/blog/<slug>` | Markdown files; categories, tags, a sidebar |
| Contact | `/contact` | Address, phones, hours, map, form |
| Booking | `/consultation` | The owner's calendar embed, stripped of distractions |
| Privacy policy, terms, licensing | `/privacy-policy` ... | Legal review recommended; say so |
| Landing pages | `/lp/<slug>`, `/lp/<slug>/thanks` | One per campaign; no site navigation |
| Not found | `404` | Served with a 404 status |

## Conventions

- **Content is data.** A repeating page type (a service, a landing page, a post) is one TypeScript type or Markdown front matter plus one component. Adding a page is adding a file and listing it.
- **Tests guard content.** Each content folder has a test for its rules: required fields, length limits for titles and descriptions, wording the business must not use, links that resolve.
- **Interior pages are simpler than the home page.** A compact hero, then content.
- **Build-time variables** start with `VITE_`, are public by definition, and have a placeholder default so the site builds without them.
- **A blank build variable means "unset".** CI passes every optional variable through, so one that was never set arrives as an empty string, and `?? default` keeps the empty string. Read every `VITE_` setting through a helper that turns blank into `undefined`, and name each variable directly so the build inlines only those:

  ```ts
  function envValue(value: string | undefined): string | undefined {
    return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
  }
  const scriptUrl = envValue(import.meta.env.VITE_LEADS_SCRIPT_URL as string | undefined) ?? DEFAULT_SCRIPT_URL;
  ```

  To let the owner switch a feature off, use an explicit word (`"off"`), never the empty string.
- **Node**: pin the current Node LTS in `.nvmrc`, set `"engines": { "node": ">=<previous LTS>" }` in `package.json`, and have CI read `.nvmrc` (`actions/setup-node` with `node-version-file`). Use the newest major of each GitHub action; old majors run on a deprecated Node and warn on every run.
- **Forms** send to a leads adapter with three modes: real, mock (local preview only, behind an explicit flag), and unconfigured (shows "unavailable" and the phone number). A production build never uses mock.
- **Old addresses** go in `public/_redirects` as permanent redirects, with and without a trailing slash.
- **Headers** in `public/_headers`: `X-Content-Type-Options: nosniff`, a referrer policy, `X-Frame-Options: SAMEORIGIN`, long cache lifetimes for hashed assets.
- **Images**: keep sources under about 1800px on the long side, save as WebP, look at every image before using it, and reject any that carries another company's name or terms. **Strip metadata when converting**: phone photos carry the GPS location where they were taken. Keep the owner's originals outside git (an ignored `reference/` folder).
- **Large files stay out of git.** Every video (even a web-sized background loop) and every 4K original goes in an R2 bucket and is served through the Worker at `/media/<path>` with byte-range support (iPhones refuse to play video without it). Commit only web-sized images.
- **Background video**: cut a 20 to 40 second silent loop (no captions burned in, no one talking to camera unless the owner wants it), H.264 at 1280px, `-an -movflags +faststart`, about 5 to 8 MB. Play it `muted loop playsInline autoPlay` over a poster image, fade it in only once it is playing, and show the poster alone when the visitor asks for reduced motion.
- **Pop-ups (modals)** that can be taller than the screen: scroll the overlay and center the panel with auto margins (`my-auto` inside a `flex items-start overflow-y-auto` overlay), never `items-center`, which pushes the top of a tall panel above the screen where nobody can scroll to it.
- **A visual cue needs words.** A bouncing arrow, an icon-only button: give it a visible label ("See our latest posts"), not only an `aria-label`.
- **Third-party embeds** (Instagram, YouTube) set the provider's cookies. Load a player only after a click where possible, and mention each provider in the privacy policy.

## How the React app is built (follow this; do not improvise a different structure)

1. **Static first.** Every page is pre-rendered at build time with `vite-react-ssg`. No page fetches its content in the browser; content is imported from `content/` at build time. Runtime JavaScript is only for interaction (menus, calculators, widgets).
2. **One route list.** `routes.tsx` lists every path and its page component. Paths are lowercase and hyphenated, without a trailing slash, matching the built files (`about.html`) and the canonical URLs.
3. **One layout with landmarks.** `<Layout>` renders `<header>` (logo and `<nav>`), `<main>` (the page's own content only) and `<footer>`. Anything else that repeats on every page (a top bar, a cookie banner) sits outside `<main>` or carries `data-md-skip`. This is what keeps the Markdown versions of pages clean (`website-setup-seo-aeo`).
4. **Every page starts with `<Seo>`.** One component sets the title, description, canonical (always `siteConfig.siteUrl` + the path, never the current host), Open Graph and X tags, and `noindex` when asked. A `<JsonLd>` component renders structured data into the static HTML. A page without `<Seo>` fails a test.
5. **Exactly one `<h1>` per page**, then `h2`/`h3` in order.
6. **Content is data.** A repeating page type is a TypeScript type plus a folder of content objects (`content/services/*.ts`) or Markdown files with front matter (`title`, `description`, `date`, `updated`, `author`, `cover`, `category`) and one page component. Adding a page means adding a file. Each content folder has a test for its rules.
7. **Business facts live in `site.config.ts` only** (name, legal name, address, phones, hours, licences, links, public keys, the site URL). Pages, the footer, structured data and `llms.txt` all read from it.
8. **Communication comes from OmniCommsAI widgets**, loaded as web components: lead and consent forms, the AI employee widget, chat, the video player, share buttons, sign-in. The site has no backend of its own for leads. Wrap each widget in one small React component that sets its attributes from `site.config.ts`.
9. **Components:** one per file, PascalCase, presentational, typed props. Brand-free building blocks go in `packages/`; anything with this business's words or look stays in `apps/web`.
10. **Styling:** Tailwind with the theme tokens from the shared preset; colours and fonts only through tokens, never hard-coded in a component.
11. **Images:** imported through Vite so their names are hashed, rendered as `<img>` with `width`, `height` and real `alt` text; the first image on a page is not lazy.
12. **Links:** react-router `<Link>` (a real `<a href>`) for internal pages; no click handlers for navigation.
13. **The build script does everything** (run from the repo root, with `SITE_URL` set in the shell or CI): `"build": "vite-react-ssg build && node scripts/build-markdown-twins.mjs apps/web/dist --site $SITE_URL && node scripts/build-seo-files.mjs apps/web/dist --site $SITE_URL --name \"<Business>\""` (scripts from `website-setup-seo-aeo`, copied into `scripts/`). CI then runs `audit-site.mjs` before deploying.
14. **Tests:** content rules per folder, every route pre-renders, every page has one `<h1>` and a `<Seo>`, forms never fake success, and the SEO/AEO audit in CI.

## Reference implementation

Sites built this way for other businesses belong to those businesses. Reuse their packages only with the owner's permission; otherwise build from this description.
