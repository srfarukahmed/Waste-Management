import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { toNodeHandler } from "better-auth/node";
import { createLocalJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { z } from "zod";
import express, { type RequestHandler } from "express";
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
  socialProviders: process.env.GOOGLE_CLIENT_ID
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
export async function provision(input: unknown, role: "operator" | "admin") {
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
