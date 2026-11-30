# Cloudflare: config, D1, secrets, deploys, domain

Every command here acts on the account that `npx wrangler whoami` prints. Check it first.

## wrangler.jsonc

Copy `templates/wrangler.jsonc`. What each part does:

- `main` is the Worker's entry file. `assets.directory` is the built site.
- `run_worker_first: ["/api/*"]` sends only API requests to Worker code. Every other request is served straight from static files, which is faster and does not count against Worker invocations.
- `html_handling: "auto-trailing-slash"` serves `/about` from `about.html`. `not_found_handling: "404-page"` serves `404.html` with a 404 status.
- Database ids in this file are identifiers, not secrets. Secrets never go here.

## D1 database

**The binding name must be the name the Worker code reads.** If the code reads `env.SITE_DB`, the binding is `SITE_DB`, whatever the owner's dashboard snippet says. The `database_name` and `database_id` come from Cloudflare.

### With wrangler (preferred)

```
npx wrangler d1 create <database-name>                 # prints the database_id
# put binding, database_name and database_id in wrangler.jsonc under d1_databases
npx wrangler d1 execute <database-name> --remote --file worker/schema.sql
npx wrangler d1 execute <database-name> --remote --command "SELECT name FROM sqlite_master WHERE type='table'"
```

If the owner already created the database in the dashboard, skip `create` and use the name and id they give you.

### With the Cloudflare API (no wrangler, or from a script)

Needs `CLOUDFLARE_API_TOKEN` (D1 Edit) and `CLOUDFLARE_ACCOUNT_ID` in the environment. Never write the token into a file.

```
# create
curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json" \
  --data '{"name":"<database-name>"}'
# the response's result.uuid is the database_id

# list
curl -sS "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"

# run SQL (one statement per call is safest)
curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database/<database_id>/query" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json" \
  --data '{"sql":"CREATE TABLE IF NOT EXISTS ..."}'
```

Check each response's `"success": true`. Cloudflare changes its API; if a call fails, read the current D1 API reference before retrying.

Write schemas with `CREATE TABLE IF NOT EXISTS` so applying them twice is harmless. Anything a visitor submits (a comment, a form) starts in a `pending` state and is shown only after the owner approves it.

## Secrets

```
npx wrangler secret put <NAME>        # prompts for the value; the owner types it
npx wrangler secret list
```

The Worker must work without each optional secret: the feature shows a fallback instead of an error.

## Deploy

```
pnpm build && npx wrangler deploy --dry-run     # shows the bindings and upload size, changes nothing
pnpm build && npx wrangler deploy               # publishes to https://<name>.<subdomain>.workers.dev
```

Build-time `VITE_` variables are read when `pnpm build` runs, so set them in the shell (local deploy) or in the Cloudflare build settings (GitHub deploy). A build with the lead key missing must produce forms that say they are unavailable.

## Automatic deploys from GitHub

Preferred: the GitHub Actions workflow in `templates/deploy.yml` (staging on push, production on tag; see section 7b of the skill). Secrets: `CLOUDFLARE_API_TOKEN` plus any Worker secrets, as GitHub repository secrets; build settings as repository variables.

Alternative without Actions: Cloudflare dashboard > Workers & Pages > Create > Import a repository, build command `pnpm build`, deploy command `npx wrangler deploy`. It deploys every push to one Worker, so it has no tagged production step. The owner does the "connect GitHub" step: it is an authorization between their two accounts.

## Pattern: owner approval for visitor submissions

Comments, testimonials and similar submissions are stored as `pending`. Two ways to approve, both easy to build into the site's Worker:

- **Email with buttons.** Each submission emails the owner (through a transactional email API such as Postmark; enabling Cloudflare Email Routing on the root domain would take over its MX records and break existing mail). Each button is an HMAC-signed link with an expiry. Opening it shows a confirmation page; only the POST from that page changes anything, so mail scanners that prefetch links cannot approve.
- **Admin page** at `/admin`, behind a Cloudflare Access self-hosted application on the domain's `/admin` path. **Never turn Access on for the whole Worker** (the Worker's own Access setting, "All traffic"): every visitor would be asked to sign in. If that happens, turn it off on the Worker's settings page and create the `/admin` path application instead. The Worker also verifies the `Cf-Access-Jwt-Assertion` token (RS256 against `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`, checking `aud`, `iss` and `exp`) and refuses everyone when Access is not configured. Add `/admin` and `/admin/*` to `run_worker_first`. Access needs a domain in the account, so it does not cover the workers.dev address.

## Moving DNS to Cloudflare

The full procedure (buying a domain at Cloudflare, creating the zone by API, importing records, the nameserver change, DNSSEC) is in `domain-and-dns.md`. Summary:

Only if the domain's DNS is somewhere else (GoDaddy, Namecheap, the old web host). The owner does the registrar steps; you prepare and check.

1. **Export the full record list from the current DNS host** (most have an export or zone file download). It cannot be read completely from outside. Mark every mail record: MX, SPF (a TXT starting `v=spf1`), DKIM (a TXT or CNAME at `<selector>._domainkey`; Google Workspace uses `google._domainkey`, Microsoft 365 uses `selector1` and `selector2`), DMARC (`_dmarc`), and any verification TXT records.
2. The owner adds the domain to the Cloudflare account (Add a domain, Free plan). Cloudflare imports what it can find. **Compare the import against the export line by line** and add anything missing, especially DKIM.
3. Delete imported parking records only. Keep the old host's root and `www` records (proxied) if you will go live with routes (the preferred, reversible way); delete them only when attaching custom domains instead.
4. If DNSSEC is on at the registrar, the owner turns it off before the next step.
5. The owner changes the nameservers at the registrar to the two Cloudflare gives. It usually takes minutes to a few hours.
6. When Cloudflare shows the domain as active, check mail: send a message to and from the domain, and look up the MX and TXT records with `dig`.
7. **Rollback:** if mail breaks, the owner puts the old nameservers back at the registrar.

## Routes on existing records (preferred for going live)

When the hostnames already have proxied DNS records (pointing at the old host), attach the Worker with routes and leave the records alone:

```
"routes": [
  { "pattern": "example.com/*", "zone_name": "example.com" },
  { "pattern": "www.example.com/*", "zone_name": "example.com" }
]
```

The records must be proxied (orange cloud). Rolling back is deleting the routes. The token needs Zone Read and Workers Routes Edit on the zone.

## Custom domain

For a hostname with no existing record (or once the old records can go). The domain's zone must be in the same Cloudflare account. Add to `wrangler.jsonc`:

```
"routes": [
  { "pattern": "example.com", "custom_domain": true },
  { "pattern": "www.example.com", "custom_domain": true }
]
```

Then deploy. Cloudflare creates the DNS records and certificates. **This is the moment the old site is replaced**, so it needs the owner's explicit go-ahead, and the checks in step 8 of the skill.

## When something fails

| Symptom | Likely cause |
|---|---|
| `You are not authenticated` | No login on this machine. The owner runs `npx wrangler login` |
| Deploy succeeds but a feature acts as if the database is missing | Binding name differs from the name in the Worker code |
| `/about` returns 404 | Built file is `about/index.html` but `html_handling` expects `about.html`, or the reverse |
| API route returns the home page | The path is missing from `run_worker_first` |
| Custom domain fails | Zone is in another account, or a DNS record for that name already exists |
