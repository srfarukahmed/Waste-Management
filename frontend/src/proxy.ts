import { NextRequest, NextResponse } from "next/server";
const pages = new Set([
  "/",
  "/about",
  "/services",
  "/waste-categories",
  "/login",
  "/register",
  "/welcome",
  "/privacy",
  "/terms",
]);
const errors: Record<string, [number, string, string]> = {
  "/401": [401, "Unauthorized", "Please sign in to continue"],
  "/403": [403, "Access denied", "Your account cannot open this page"],
  "/500": [500, "500 · Service unavailable", "Please try again in a moment"],
};
const dashboardPaths = new Set([
  "/dashboard",
  "/dashboard/request-pickup",
  "/dashboard/payments",
  "/operator/dashboard",
  "/operator/recycling",
  "/admin/dashboard",
  "/admin/categories",
  "/admin/areas",
  "/admin/accounts",
  "/admin/operators",
  "/admin/centers",
  ...["/dashboard", "/operator/dashboard", "/admin/dashboard"].flatMap((d) => [
    d + "/profile",
    d + "/notifications",
  ]),
  ...["/dashboard", "/operator", "/admin"].map((d) => d + "/requests"),
]);

async function recordStatus(req: NextRequest, id: string) {
  const cookie =
    req.cookies.get("__Secure-better-auth.session_token") ??
    req.cookies.get("better-auth.session_token");
  if (!cookie) return 401;
  const origin = process.env.API_ORIGIN || "http://localhost:4000";
  const options = {
    cache: "no-store" as const,
    redirect: "error" as const,
    signal: AbortSignal.timeout(30000),
  };
  try {
    const auth = await fetch(origin + "/api/auth/token", {
      ...options,
      headers: { cookie: cookie.name + "=" + encodeURIComponent(cookie.value) },
    });
    if (!auth.ok) return auth.status;
    const { token } = await auth.json();
    if (!token) return 401;
    const result = await fetch(origin + "/api/requests/" + id + "/access", {
      ...options,
      headers: { Authorization: "Bearer " + token },
    });
    return result.status;
  } catch {
    return 503;
  }
}
export async function proxy(req: NextRequest) {
  let path = req.nextUrl.pathname;
  if (pages.has(path) || dashboardPaths.has(path)) return NextResponse.next();
  const record =
    /^\/(?:admin|dashboard|operator)\/requests\/([a-f0-9]{24})$/.exec(path);
  if (record) {
    const status = await recordStatus(req, record[1]);
    if (status === 401)
      return NextResponse.redirect(new URL("/login", req.url));
    if (status === 200) return NextResponse.next();
    if (status !== 404) path = "/500";
  }
  const [status, title, detail] = errors[
    path === "/server-error" ? "/500" : path
  ] ?? [404, "404 · Page not found", "We couldn’t find that page"];
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | ReLoop</title><style>body{font:17px system-ui;margin:0;min-height:100dvh;display:grid;place-items:center;background:#edf8f3;color:#102d28}main{text-align:center;padding:30px}img{display:block;margin:auto auto 10px}h2{letter-spacing:-.04em;font-size:clamp(28px,5vw,56px);margin:28px 0 0}a{display:inline-block;margin:15px;padding:13px 24px;border-radius:50px;background:#047552;color:white;text-decoration:none}@media(prefers-color-scheme:dark){body{background:#101b21;color:white}}</style></head><body><main><img src="/icon.svg" alt="" width="55"/><strong>ReLoop</strong><h2>${title}</h2><p>${detail}</p><a href="${status === 401 ? "/login" : "/"}">${status === 401 ? "Login" : "Return home"}</a></main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
export const config = {
  matcher: [
    "/((?!api/|_next/|icon.svg|pickup.svg|favicon.ico|robots.txt|sitemap.xml).*)",
  ],
};
