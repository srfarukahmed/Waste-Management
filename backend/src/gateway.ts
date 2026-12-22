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
  app.set("trust proxy", 1);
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
