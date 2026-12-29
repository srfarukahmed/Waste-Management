// Start the database connection while Node loads the auth dependencies.
import {
  db,
  origin,
  env,
  check,
  person,
  users,
  phone,
  str,
  id,
  errors,
} from "./db.js";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins/jwt";
import { toNodeHandler } from "better-auth/node";
import { createLocalJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { z } from "zod";
import express, { type RequestHandler } from "express";
export const auth = betterAuth({
  baseURL: origin,
  secret: env("BETTER_AUTH_SECRET"),
  trustedOrigins: [origin],
  database: mongodbAdapter(db),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  user: {
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "customer" },
      active: { type: "boolean", input: false, defaultValue: true },
      phone: { type: "string", required: false },
    },
  },
  socialProviders:
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env("GOOGLE_CLIENT_ID"),
            clientSecret: env("GOOGLE_CLIENT_SECRET"),
          },
        }
      : {},
  plugins: [
    jwt({
      jwt: {
        issuer: origin,
        audience: "loopkind",
        expirationTime: "10m",
        definePayload: ({ user, session }) => ({
          sub: user.id,
          sid: session.id,
        }),
      },
    }),
  ],
});
export const credentials = z.object({
  name: str,
  email: z.email().toLowerCase(),
  phone,
  password: z.string().min(8).max(128),
});
export async function provision(
  input: unknown,
  role: "operator" | "admin" | "customer",
) {
  const body = credentials.parse(input);
  const result = await auth.api.signUpEmail({ body });
  check(result.user.id && result.token, "Account already exists", 409);
  const user = await users.findOneAndUpdate(
    { _id: new ObjectId(result.user.id), role: "customer" },
    { $set: { role } },
    { returnDocument: "after" },
  );
  check(user, "Account creation failed");
  await db.collection("session").deleteMany({ userId: user._id });
  return person(user);
}
export const identity = express();
identity.all("/api/auth/*path", (req, res, next) => {
  if (
    !/^\/api\/auth\/(sign-in\/(email|social)|callback\/google|link-social|get-session|sign-out|change-password|token|jwks)$/.test(
      req.path,
    )
  )
    return res.sendStatus(404);
  return toNodeHandler(auth)(req, res);
});
identity.post("/api/register", express.json(), async (req, res) => {
  const body = credentials.parse(req.body);
  const result = await auth.api.signUpEmail({ body, asResponse: true });
  for (const cookie of result.headers.getSetCookie())
    res.append("set-cookie", cookie);
  res.status(result.status).json(await result.json());
});
identity.use(errors);
export const protect: RequestHandler = async (req, res, next) => {
  try {
    const raw = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    check(raw);
    const keys = await auth.api.getJwks();
    const { payload } = await jwtVerify(raw, createLocalJWKSet(keys), {
      issuer: origin,
      audience: "loopkind",
      requiredClaims: ["exp", "sub", "sid"],
    });
    const uid = new ObjectId(id.parse(payload.sub));
    const [user, session] = await Promise.all([
      users.findOne({ _id: uid, active: { $ne: false } }),
      db.collection("session").findOne({
        _id: new ObjectId(id.parse(payload.sid)),
        userId: uid,
        expiresAt: { $gt: new Date() },
      }),
    ]);
    check(
      user && session && ["admin", "customer", "operator"].includes(user.role),
    );
    res.locals.user = person(user);
    next();
  } catch {
    res.status(401).json({
      message: "Session expired or account inactive. Please sign out.",
    });
  }
};
export const only =
  (...roles: string[]): RequestHandler =>
  (_req, res, next) => {
    check(roles.includes(res.locals.user.role), "Access denied", 403);
    next();
  };
