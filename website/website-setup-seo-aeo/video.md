# Video SEO

Sources: [Video SEO best practices](https://developers.google.com/search/docs/appearance/video), [Video structured data](https://developers.google.com/search/docs/appearance/structured-data/video), [Video sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/video-sitemaps).

## Rules for every video

- **Embed it with a real element**: `<video>`, `<iframe>`, `<embed>` or `<object>`, present when the page loads. No click, tap or swipe needed for the element to exist. Not behind a `#` fragment. Not hidden behind other elements.
- **A watch page** for each video that matters: a page whose main purpose is that one video, with its own title and description, indexed and performing in Search. A blog post or product page with a secondary video is not a watch page; it may still get a video badge.
- **A stable thumbnail** at one URL used everywhere (the `poster`, `thumbnailUrl`, `og:video:image`, the sitemap): at least 60×30, BMP, GIF, JPEG, PNG, WebP, SVG or AVIF, crawlable (not blocked, no login), not a data URL. Signed URLs that expire are not stable.
- **Fetchable files** for previews and key moments: the file or HLS playlist at a stable URL, allowed by robots.txt. Supported types include MP4, WebM, MOV, M4V, M3U8, OGV.
- **Third-party hosts (YouTube, Vimeo):** still add structured data to your page; Google may index the video on both your page and the host's.
- **Controls:** `max-video-preview:[seconds]`, `nosnippet` (no preview), `noindex`/404/removal request to drop it, `expires` or `<video:expiration_date>` only for videos that really expire, `regionsAllowed` or `ineligibleRegion` for regional limits.

## VideoObject (JSON-LD, on the watch page)

**Required** (without all three, write no VideoObject at all: incomplete markup is reported as invalid):

| Property | Rule |
|---|---|
| `name` | Unique per video |
| `thumbnailUrl` | The stable thumbnail above |
| `uploadDate` | ISO 8601, with a time zone (`2026-11-01T09:00:00-06:00`) |

**Recommended:** `description` (unique), `duration` (ISO 8601, `PT4M30S`), `contentUrl` (the media file, not the page; preferred over `embedUrl` when available), `embedUrl` (the player URL, not the page), `creator`/`author`, `expires`, `regionsAllowed`/`ineligibleRegion`, `interactionStatistic` (`InteractionCounter` with `WatchAction`), `hasPart` (Clips), `publication` (`BroadcastEvent` for live), `transcript`.

**Key moments, Clip** (video ≥30 seconds, deep-linkable):
- `name` and `startOffset` (seconds) required, `endOffset` recommended.
- `url` required: **the same URL path as the page plus a query parameter**, e.g. `https://example.com/videos/intro?t=120`. Never a `#t=` fragment.
- No two clips with the same start time. The player must actually start at `?t=`.

**SeekToAction** (lets Google find moments itself; needs fetchable video files): `potentialAction` `{ "@type": "SeekToAction", "target": "https://example.com/videos/intro?t={seek_to_second_number}", "startOffset-input": "required name=seek_to_second_number" }`.

**Live:** `publication` → `BroadcastEvent` with `isLiveBroadcast: true`, `startDate`, and `endDate` once it ends.

## Video sitemap entries

Namespace `http://www.google.com/schemas/sitemap-video/1.1`; one `<video:video>` per video inside the page's `<url>`:
- Required: `video:thumbnail_loc`, `video:title`, `video:description` (≤2048 characters, matching the page), and `video:content_loc` and/or `video:player_loc` (neither may equal `<loc>`; `content_loc` must not be HTML).
- Optional: `video:duration` (1-28800 seconds), `video:publication_date`, `video:expiration_date`, `video:restriction`, `video:platform`, `video:family_friendly`, `video:requires_subscription`, `video:live`, `video:tag` (≤32), `video:uploader`.
- Removed: `video:category`, `video:gallery_loc`, `video:price`, `video:tvshow`.
- Best: generate the entries from each page's VideoObject at build time, so the two can never disagree.

## Gated videos (a lead form partway through)

- A client-side gate is fine: the page, the VideoObject and the files stay public, and Google sees what visitors see before the gate. Tell the owner: a public file can be downloaded past the gate.
- Do not mark it paywalled (`isAccessibleForFree: false`) for a lead form; it is not a paywall.
- Do not put signed, expiring addresses in `thumbnailUrl` or `contentUrl`. A private (signed) video is not indexable; give it a stable `poster` or keep it out of search.
- A full public transcript helps search and AI answers; if the owner wants the gated part private, publish the transcript up to the gate and a summary. Ask.

## Checklist for one video

- [ ] Watch page (or decided it is a secondary video)
- [ ] `name`, stable `thumbnailUrl`, `uploadDate` with time zone; `description`, `duration`, `contentUrl` or `embedUrl`
- [ ] Chapters as Clips with `?t=` URLs, and the player honours `?t=`
- [ ] VideoObject in the **built** HTML (pre-rendered), once (no duplicate from the player)
- [ ] Sitemap entry generated from it
- [ ] Transcript or summary as visible text on the page
- [ ] Rich Results Test passes; URL Inspection shows the video in rendered HTML
