// worker/src/index.ts: the smallest useful Worker. Static pages never reach this code;
// only /api/* does (see run_worker_first in wrangler.jsonc).
// D1Database comes from the @cloudflare/workers-types dev dependency (add it to the tsconfig "types").

type Env = {
  /** The built static site, bound by Cloudflare. */
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  /** Optional D1 database. Every handler must cope with it being absent. */
  SITE_DB?: D1Database;
  /** "production" on the live copy (set under env.production in wrangler.jsonc); anything else is staging. */
  ENVIRONMENT?: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * Staging is kept out of search: static files get X-Robots-Tag from _headers (mark-noindex.mjs), but
 * responses made here (API answers, media from R2) do not pass through _headers, so add it here too.
 */
function forEnvironment(response: Response, env: Env): Response {
  if (env.ENVIRONMENT === "production") return response;
  const r = new Response(response.body, response);
  r.headers.set("X-Robots-Tag", "noindex, nofollow");
  return r;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return forEnvironment(await route(request, env), env);
  },
};

async function route(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/health") return json({ ok: true, database: Boolean(env.SITE_DB) });

    // Add one line per endpoint, each handler in its own file with its own tests.
    // if (pathname === "/api/comments") return handleComments(request, env.SITE_DB);

    if (pathname.startsWith("/api/")) return json({ error: "not-found" }, 404);
    return env.ASSETS.fetch(request);
}
