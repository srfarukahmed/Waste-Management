import { randomUUID } from "node:crypto";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import http from "node:http";
import https from "node:https";
export type Pools = Record<
  "identity" | "operations" | "integrations" | "billing",
  string[]
>;
export function gateway(pools: Pools) {
  const app = express();
  app.use(helmet());
  // Only opaque invalidation tokens leave the gateway. All data is re-read with normal authorization.
  let catalogVersion = randomUUID(),
    dashboardVersion = randomUUID();
  const waiting = new Set<() => void>();
  app.get("/api/changes", (req, res) => {
    const current = () =>
      req.query.scope === "catalog" ? catalogVersion : dashboardVersion;
    res.setHeader("Cache-Control", "no-store");
    const reply = () => {
      if (!res.writableEnded) res.json({ version: current() });
    };
    if (req.query.since !== current() || waiting.size >= 500) {
      reply();
      return;
    }
    const wake = () => {
      if (req.query.since !== current()) reply();
    };
    waiting.add(wake);
    const timer = setTimeout(reply, 16000);
    res.once("close", () => {
      clearTimeout(timer);
      waiting.delete(wake);
    });
  });
  app.set("trust proxy", 1);
  app.get("/", (req, res) => {
    res.vary("Accept");
    if (req.accepts(["json", "html"]) !== "html") {
      return res.json({
        name: "ReLoop API",
        links: { health: "/health", catalog: "/api/catalog" },
      });
    }
    res.type("html").send(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ReLoop API</title>
<style>
  body { margin: 0; background: #f4f8f5; color: #103d32; font: 1rem/1.6 system-ui, sans-serif }
  main { max-width: 32rem; margin: 12vh auto; padding: 1.5rem }
  h1 { font-size: 2.5rem; letter-spacing: -.05em; margin: 0 }
  p { margin: .5rem 0 2rem }
  a { display: flex; justify-content: space-between; gap: .5rem; flex-wrap: wrap;
      background: white; color: #09634d; padding: 1rem; margin: .75rem 0;
      border: 1px solid #cbded6; border-radius: .8rem; text-decoration: none }
  a:hover, a:focus-visible { border-color: #09634d; text-decoration: underline }
</style>
<main>
  <h1>ReLoop API</h1>
  <p>Waste collection and recycling services for Dhaka</p>
  <a href="/health">Gateway health <code>GET /health</code></a>
  <a href="/api/catalog">Public catalog <code>GET /api/catalog</code></a>
</main>
</html>`);
  });
  app.get("/health", (_, res) => res.json({ ok: true }));
  app.use(
    ["/api/upload", "/api/assistant", "/api/register", "/api/auth/sign-in"],
    rateLimit({ limit: 60, windowMs: 60000 }),
  );
  app.use((req, res) => {
    if (!req.path.startsWith("/api/")) return res.sendStatus(404);
    if (
      req.method === "POST" &&
      req.headers.origin &&
      req.headers.origin !== process.env.APP_URL
    )
      return res.sendStatus(403);
    const pool =
      req.path.startsWith("/api/auth/") || req.path === "/api/register"
        ? pools.identity
        : req.path.startsWith("/api/images/") ||
            req.path === "/api/upload" ||
            req.path === "/api/assistant"
          ? pools.integrations
          : req.path.endsWith("/pay") || req.path === "/api/stripe/webhook"
            ? pools.billing
            : pools.operations;
    const version =
      req.path === "/api/catalog" ? catalogVersion : dashboardVersion;
    const target = new URL(pool[0]);
    pool.push(pool.shift()!);
    const { host, connection, ...headers } = req.headers;
    const upstream = (target.protocol === "https:" ? https : http).request(
      target,
      {
        path: req.originalUrl,
        headers: { ...headers, host: target.host },
        method: req.method,
        timeout: 60000,
      },
      (response) => {
        if (
          req.method === "POST" &&
          response.statusCode &&
          response.statusCode < 300 &&
          /^\/api\/(manage|requests|profile|stripe|register)(\/|$)/.test(
            req.path,
          )
        ) {
          if (req.path.startsWith("/api/manage/"))
            catalogVersion = randomUUID();
          dashboardVersion = randomUUID();
          for (const wake of waiting) wake();
        }
        if (req.path === "/api/catalog" || req.path === "/api/dashboard")
          response.headers["x-loopkind-version"] = version;
        res.writeHead(response.statusCode || 502, {
          ...response.headers,
          "cache-control": "private, no-store",
        });
        response.pipe(res);
      },
    );
    upstream.on("timeout", () => upstream.destroy());
    upstream.on("error", () => {
      if (!res.headersSent)
        res.status(502).json({ message: "Service temporarily unavailable" });
    });
    req.pipe(upstream);
  });
  return app;
}
