# Domain and DNS

**Cloudflare holds the domain's DNS for every site**, wherever the site itself is hosted (a Cloudflare Worker, Vercel, Netlify or another host). Cloudflare DNS is fast, free, and puts the domain, its email records, certificates, redirects, bot protection and analytics in one account the owner controls. Later, domains will connect through OmniCommsAI; until then, follow this file.

Every action here acts on the account and zone you verify first (`npx wrangler whoami`, or the token's account). Each step that changes DNS needs the owner's go-ahead (through OmniCommsAI, an approval request).

## Pick the case

| The owner… | Do |
|---|---|
| **has no domain** | Recommend buying it at **Cloudflare Registrar** (dashboard > Domain Registration > Register Domains). The owner buys it (it needs their payment details); it then uses Cloudflare DNS automatically. Skip to "Records for the site" |
| **has the domain at Cloudflare already** | Skip to "Records for the site" |
| **has the domain elsewhere** (GoDaddy, Namecheap, Squarespace, Wix, the old web host) | Move only the **DNS** to Cloudflare (below). The registration can stay where it is; transferring it to Cloudflare Registrar later is optional (usually allowed once the domain is more than 60 days past its last registration or transfer) |

## Moving DNS to Cloudflare (domain registered elsewhere)

This is the step that can take down the business's email. Follow it exactly.

1. **Get the full current record list.** Ask the owner to export a zone file from the current DNS host (most have "Export" or "Download zone file"). DNS cannot be listed completely from outside. Mark every mail record: MX, SPF (`TXT v=spf1 …`), DKIM (`<selector>._domainkey`: Google Workspace `google._domainkey`, Microsoft 365 `selector1`/`selector2`), DMARC (`_dmarc`), and verification TXT records.
2. **Create the zone in the site's Cloudflare account** (dashboard: Domains > Onboard a domain, Free plan; or the API):
   ```
   curl -sS https://api.cloudflare.com/client/v4/zones \
     -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json" \
     --data '{"account":{"id":"<account id>"},"name":"example.com","type":"full"}'
   ```
   The reply's `result.name_servers` are the two nameservers to give the owner; `result.id` is the zone id.
3. **Load the records.** Import the owner's zone file (`POST /zones/<zone id>/dns_records/import`, multipart field `file`), or add them one by one (`POST /zones/<zone id>/dns_records` with `type`, `name`, `content`, `ttl`, `proxied`). Then **compare Cloudflare's list with the export line by line** (`GET /zones/<zone id>/dns_records`) and add anything missing, DKIM especially. Mail, verification and third-party records are **DNS only** (grey cloud).
4. **Send the owner their two Cloudflare nameservers**, exactly as given, with these instructions for their registrar:
   - If DNSSEC is on at the registrar, turn it off first (changing nameservers with DNSSEC on can make the domain unreachable).
   - Replace the existing nameservers with the two Cloudflare ones. Nothing else changes at the registrar.
5. **Wait for activation** (minutes to 24 hours): Cloudflare emails the owner and the zone shows **Active**; `dig NS example.com +short` shows the Cloudflare nameservers.
6. **Check mail before anything else:** a message to and from the domain, `dig MX example.com`, `dig TXT example.com`, `dig TXT _dmarc.example.com`. **Rollback:** the owner puts the old nameservers back.
7. Turn DNSSEC on again, now in Cloudflare (DNS > Settings), and give the owner the DS record to add at their registrar.

## Records for the site

**On a Cloudflare Worker** (this skill's default): do not create web records by hand.
- **Hostnames that already have proxied records** (the old site): attach the Worker with **routes** and leave the records (see `cloudflare.md`, "Routes on existing records"). Instant rollback by removing the routes.
- **Hostnames with no record** (a new domain): attach them as **custom domains** in `wrangler.jsonc`; Cloudflare creates the records and the certificate.
- `www` and the bare domain both serve the site; one redirects to the other (a redirect rule, or `_redirects`), and the canonical URLs use the one that stays.

**On another host (Vercel, Netlify, others):** the site still deploys from its GitHub repo through that host's Git integration. Add the domain in the host's dashboard, then create **exactly the records it shows** (they differ per host and change over time) in Cloudflare, usually **DNS only** (grey cloud) so the host can issue its certificate, unless the host documents proxying through Cloudflare. Keep redirects and canonical URLs consistent as above. What changes on such a host:
- **Staging** is the host's preview deployments (check they send `X-Robots-Tag: noindex`; most do) or a staging branch with the same noindex rules.
- **Headers and redirects** go in the host's config (`vercel.json` `headers` and `redirects`, Netlify `_headers` and `_redirects`): the security headers, the `.md` twin rules (`text/markdown` and the canonical `Link` header) and old-URL redirects.
- **Server code** (forms relays, a database) uses the host's functions and its own storage instead of the Worker, D1 and R2; OmniCommsAI widgets need none of it.

**Never remove or change** MX, SPF, DKIM, DMARC, verification records or other subdomains as part of a website change.

## A new domain: email and DNSSEC

- **Email:** a brand-new domain has none. Ask how the owner wants it: Google Workspace or Microsoft 365 (follow the provider's records exactly, DNS only), or **Cloudflare Email Routing** to forward `hello@<domain>` to an inbox they already have (it adds its own MX records; fine on a new domain, but never on a domain that already receives mail elsewhere). Add SPF and DMARC either way.
- **DNSSEC:** a domain bought at Cloudflare Registrar can turn it on in one step (DNS > Settings). Do it after the site is live.

## Token permissions for DNS work

The single permission list is in `SKILL.md` section 2 (Zone Read, DNS Edit, Workers Routes Edit; Zone Edit only to create a zone). Registration itself stays with the owner in the dashboard.
