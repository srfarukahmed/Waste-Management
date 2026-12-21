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
app.post(
  ["/api/manage/:kind", "/api/manage/:kind/remove"],
  only("admin"),
  async (req, res) => {
    const kind = z
      .enum(["categories", "areas", "centers", "operators"])
      .parse(req.params.kind);
    const v = req.body,
      oid = v.id ? new ObjectId(id.parse(v.id)) : undefined;
    const ops = kind === "operators",
      remove = req.path.endsWith("/remove");
    if (remove) {
      check(oid);
      const key = {
        categories: "items.id",
        areas: "area.id",
        operators: "operator.id",
        centers: "items.centerId",
      }[kind];
      const used = await Pickup.exists({ [key]: v.id });
      if (ops) {
        const filter = { _id: oid, role: "operator" };
        if (used) await users.updateOne(filter, { $set: { active: false } });
        else if ((await users.deleteOne(filter)).deletedCount) {
          for (const col of ["session", "account"])
            await users.db.collection(col).deleteMany({ userId: oid });
        }
      } else if (used)
        await records.updateOne(
          { _id: oid, kind },
          { $set: { active: false } },
        );
      else await records.deleteOne({ _id: oid, kind });
    } else {
      const common = {
        active: z.enum(["true", "false"]).parse(v.active) === "true",
        name: str.parse(v.name),
      };
      if (ops) {
        const target = oid || new ObjectId((await provision(v, "operator")).id);
        await users.updateOne(
          { _id: target, role: "operator" },
          { $set: { ...common, phone: phone.parse(v.phone) } },
        );
      } else {
        const values = {
          kind,
          ...common,
          description: str.parse(v.description),
          ...(kind === "categories"
            ? {
                price: positive.parse(v.price),
                examples: str.parse(v.examples),
                image: photo.parse(v.image),
              }
            : { city: str.parse(v.city) }),
        };
        if (oid) await records.updateOne({ _id: oid, kind }, { $set: values });
        else await records.insertOne(values);
      }
    }
    res.json({ ok: true });
  },
);
async function active(kind: string, key: string) {
  const record = await records.findOne({
    _id: new ObjectId(id.parse(key)),
    kind,
    active: true,
  });
  check(record, "Selection no longer available");
  return entry(record);
}
