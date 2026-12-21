import { provision } from "./auth.js";
import { env, users } from "./db.js";
import mongoose from "mongoose";
try {
  if (await users.countDocuments({ role: "admin" }))
    throw Error("Administrator already exists");
  await provision(
    {
      name: env("ADMIN_NAME"),
      email: env("ADMIN_EMAIL"),
      phone: env("ADMIN_PHONE"),
      password: env("ADMIN_PASSWORD"),
    },
    "admin",
  );
  console.log("Administrator created");
} finally {
  await mongoose.disconnect();
}
