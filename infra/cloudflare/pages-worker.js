const UPSTREAM = "https://annie-agent.drawr-edge.workers.dev";
const API_PREFIXES = ["/api/", "/auth/", "/webhooks/", "/artifacts/", "/files/", "/calendar/", "/kill/", "/a2a", "/.well-known/"];
const API_EXACT = new Set(["/message", "/monitor", "/ws", "/mcp", "/health", "/a2a"]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isApi = API_EXACT.has(url.pathname) || API_PREFIXES.some((p) => url.pathname.startsWith(p));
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
