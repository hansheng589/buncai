// Proxy /cloud/* to the private File Browser running on the VPS,
// exposed through a Cloudflare quick tunnel. Update ORIGIN if the
// tunnel address ever changes (only on tunnel restart).
const ORIGIN = "https://helps-stat-autumn-semiconductor.trycloudflare.com";

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const target = ORIGIN + url.pathname + url.search;
  const headers = new Headers(context.request.headers);
  headers.delete("host");
  const init = {
    method: context.request.method,
    headers,
    redirect: "manual",
  };
  if (!["GET", "HEAD"].includes(context.request.method)) {
    init.body = context.request.body;
    init.duplex = "half";
  }
  const resp = await fetch(target, init);
  const outHeaders = new Headers(resp.headers);
  // keep redirects inside /cloud
  const loc = outHeaders.get("location");
  if (loc && loc.startsWith(ORIGIN)) {
    outHeaders.set("location", loc.slice(ORIGIN.length));
  }
  return new Response(resp.body, {
    status: resp.status,
    statusText: resp.statusText,
    headers: outHeaders,
  });
}
