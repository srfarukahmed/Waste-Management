import express from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { protect, only, provision } from "./auth.js";
import {
  Pickup,
  records,
  users,
  alerts,
  scope,
  save,
  person,
  entry,
  check,
  errors,
  photo,
  image,
  id,
  str,
  optional,
  positive,
  phone,
  weight,
  fee,
  units,
} from "./db.js";
import { report } from "./report.js";
const app = express();
export const operations = app;
app.use(express.json());
async function catalog(all = false) {
  const read = async (kind: string) =>
    (
      await records
        .find({ kind, ...(all ? {} : { active: true }) })
        .sort({ name: 1 })
        .toArray()
    ).map(entry);
  return {
    categories: await read("categories"),
    areas: await read("areas"),
    centers: await read("centers"),
  };
}
app.get("/api/catalog", async (_, res) => res.json(await catalog()));
app.use(protect);
app.get("/api/me", (_, res) => res.json(res.locals.user));
app.post("/api/profile", async (req, res) => {
  const current = res.locals.user;
  const v = z
    .object({
      name: str,
      phone,
      image:
        req.body.image && current.image === req.body.image
          ? z.literal(current.image)
          : image,
    })
    .parse(req.body);
  await users.updateOne({ _id: new ObjectId(res.locals.user.id) }, { $set: v });
  res.json({ ok: true });
});
app.get("/api/dashboard", async (_, res) => {
  const u = res.locals.user,
    admin = u.role === "admin";
  const [requests, notifications, stats, lists] = await Promise.all([
    Pickup.find(scope(u)).sort({ createdAt: -1 }),
    alerts.find({ recipient: u.id }).sort({ at: -1 }).limit(100).toArray(),
    report(u),
    catalog(admin),
  ]);
  res.json({
    ...lists,
    ...stats,
    alerts: notifications.map((n) => ({ ...n, eventId: String(n._id) })),
    requests,
    operators: admin
      ? (await users.find({ role: "operator" }).toArray()).map(person)
      : [],
  });
});
