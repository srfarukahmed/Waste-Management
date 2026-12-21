import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
const mongo = await MongoMemoryReplSet.create({
  binary: { version: "8.0.12" },
  replSet: { count: 1 },
});
Object.assign(process.env, {
  DEMO_IMAGES: "1",
  SERVICE: "all",
  PORT: process.env.SMOKE_TEST ? "4402" : "4000",
  APP_URL: "http://localhost:3000",
  MONGODB_URI: mongo.getUri("preview"),
  BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
});
const { default: sharp } = await import("sharp");
const { storePreviewImage } = await import("../src/integrations.js");
const { records } = await import("../src/db.js");
const { provision, auth } = await import("../src/auth.js");
const password = randomBytes(10).toString("hex");
for (const name of ["admin", "operator", "customer"] as const) {
  const body = {
    name,
    email: name + "@example.com",
    phone: "1234567890",
    password,
  };
  if (name === "customer") await auth.api.signUpEmail({ body });
  else await provision(body, name);
}
for (const [name, description, examples, price, color, symbol] of [
  [
    "Paper",
    "Keep sheets and packaging dry and flat.",
    "Newspapers, cartons, notebooks",
    1.25,
    "#e3ebc8",
    "▤",
  ],
  [
    "Metal",
    "Empty and rinse containers before pickup.",
    "Aluminum cans, steel tins",
    2.5,
    "#c8e8e2",
    "⚙",
  ],
  [
    "Glass",
    "Separate intact glass containers from other materials.",
    "Bottles, jars",
    1.5,
    "#ffe2b5",
    "♧",
  ],
] as const) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220"><rect width="400" height="220" fill="' +
    color +
    '"/><circle cx="200" cy="110" r="85" fill="#ffffff70"/><text x="200" y="146" text-anchor="middle" fill="#13533e" font-size="110">' +
    symbol +
    "</text></svg>";
  await records.insertOne({
    kind: "categories",
    active: true,
    name,
    description,
    examples,
    price,
    image: await storePreviewImage(
      await sharp(Buffer.from(svg)).webp().toBuffer(),
    ),
  });
}
await records.insertMany([
  {
    kind: "areas",
    active: true,
    name: "Dhanmondi",
    city: "Dhaka",
    description: "Residential and business pickups.",
  },
  {
    kind: "centers",
    active: true,
    name: "Demo recovery center",
    city: "Dhaka",
    description: "Test facility",
  },
]);
await import("../src/start.js");
console.log(
  "Temporary preview accounts: admin@example.com, operator@example.com, customer@example.com. Password:",
  password,
);
const close = async () => {
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(0);
};
process.on("SIGINT", close);
if (process.env.SMOKE_TEST) {
  const r = await fetch("http://127.0.0.1:4402/api/catalog");
  if (!r.ok || ((await r.json()) as any).categories.length !== 3)
    throw Error("Startup failed");
  console.log("Startup smoke test passed");
  await close();
}
