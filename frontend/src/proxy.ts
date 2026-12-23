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
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (pages.has(path) || /^\/(?:admin|dashboard|operator)(?:\/|$)/.test(path))
    return NextResponse.next();
  const [status, title, detail] = errors[
    path === "/server-error" ? "/500" : path
  ] ?? [404, "404 · Page not found", "We couldn’t find that page"];
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | LoopKind</title><style>body{font:17px system-ui;margin:0;min-height:100dvh;display:grid;place-items:center;background:#edf8f3;color:#102d28}main{text-align:center;padding:30px}img{display:block;margin:auto auto 10px}h2{letter-spacing:-.04em;font-size:clamp(28px,5vw,56px);margin:28px 0 0}a{display:inline-block;margin:15px;padding:13px 24px;border-radius:50px;background:#047552;color:white;text-decoration:none}@media(prefers-color-scheme:dark){body{background:#101b21;color:white}}</style></head><body><main><img src="/icon.svg" alt="" width="55"/><strong>LoopKind</strong><h2>${title}</h2><p>${detail}</p><a href="${status === 401 ? "/login" : "/"}">${status === 401 ? "Login" : "Return home"}</a></main></body></html>`,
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
