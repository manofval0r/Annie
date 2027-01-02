const UPSTREAM = "https://annie-agent.drawr-edge.workers.dev";
const API_PREFIXES = ["/api/", "/auth/", "/webhooks/", "/artifacts/", "/files/", "/calendar/", "/kill/", "/a2a", "/.well-known/"];
const API_EXACT = new Set(["/message", "/monitor", "/ws", "/mcp", "/health", "/a2a"]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isApi = API_EXACT.has(url.pathname) || API_PREFIXES.some((p) => url.pathname.startsWith(p));
    // A first-time visitor to the bare address gets the landing page. Anyone with a session (signed in,
    // or a guest who has used Annie) gets the chat, and so does any link that carries a query.
    if (url.pathname === "/" && !url.search && !/(^|;\s*)annie_session=/.test(request.headers.get("cookie") || "")) {
      const page = await env.ASSETS.fetch(new URL("/welcome", url));
      const res = new Response(page.body, page);
      res.headers.set("vary", "cookie");
      res.headers.set("cache-control", "private, no-cache");
      return res;
    }
    if (!isApi) return env.ASSETS.fetch(request);

    const target = new URL(url.pathname + url.search, UPSTREAM);
    const headers = new Headers(request.headers);
    headers.set("x-forwarded-host", url.host);
    // The visitor's city and country, for the Devices screen. The API sees this proxy, not them.
    // Whatever the visitor sent under these names is replaced.
    headers.set("x-annie-city", encodeURIComponent(request.cf?.city || ""));
    headers.set("x-annie-country", request.cf?.country || "");
    const init = { method: request.method, headers, redirect: "manual" };
    if (request.method !== "GET" && request.method !== "HEAD") {
      init.body = request.body;
    }
    return fetch(target.toString(), init);
  },
};
