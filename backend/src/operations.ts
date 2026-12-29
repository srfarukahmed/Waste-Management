import { accounts } from "./accounts.js";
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
  maxFee,
  fee,
  applyWeightPricing,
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
  const [categories, areas, centers] = await Promise.all([
    read("categories"),
    read("areas"),
    read("centers"),
  ]);
  return {
    maxFee,
    googleEnabled: Boolean(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
    ),
    stripeEnabled: Boolean(
      /^(?:rk|sk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "") &&
      process.env.STRIPE_WEBHOOK_SECRET,
    ),
    categories,
    areas,
    centers,
  };
}
app.get("/api/catalog", async (_, res) => res.json(await catalog()));
app.use(protect);
app.use(accounts);
app.get("/api/requests/:id/access", async (req, res) => {
  const found = await Pickup.exists({
    _id: id.parse(req.params.id),
    ...scope(res.locals.user),
  });
  res
    .set("Cache-Control", "private, no-store")
    .status(found ? 200 : 404)
    .json({ available: !!found });
});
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
  requests.forEach(applyWeightPricing);
  const directory = admin
    ? (
        await users
          .find({ role: { $in: ["customer", "admin", "operator"] } })
          .sort({ name: 1 })
          .toArray()
      ).map(person)
    : undefined;
  res.set("Cache-Control", "private, no-store").json({
    directory,
    viewer: u,
    ...lists,
    ...stats,
    alerts: notifications.map((n) => ({ ...n, eventId: String(n._id) })),
    requests,
    operators: directory?.filter((p) => p.role === "operator") ?? [],
  });
});
async function retireOperator(
  oid: ObjectId,
  changes?: Record<string, unknown>,
) {
  const filter = { _id: oid, role: "operator" };
  await Pickup.db.transaction(async (session) => {
    const used = await Pickup.findOne({ "operator.id": String(oid) })
      .session(session)
      .select("_id");
    const open = await Pickup.exists({
      "operator.id": String(oid),
      status: { $nin: ["COMPLETED", "CANCELLED", "REJECTED"] },
    }).session(session);
    check(
      !open,
      "This operator still has open pickups. Reassign them before collection or finish processing first.",
      409,
    );
    await users.db
      .collection("session")
      .deleteMany({ userId: oid }, { session });
    if (used || changes) {
      const updated = await users.updateOne(
        filter,
        { $set: { ...changes, active: false } },
        { session },
      );
      check(updated.matchedCount, "Operator unavailable", 404);
    } else if ((await users.deleteOne(filter, { session })).deletedCount) {
      await alerts.deleteMany({ recipient: String(oid) }, { session });
      for (const col of ["account"])
        await users.db.collection(col).deleteMany({ userId: oid }, { session });
    }
  });
}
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
      if (ops) await retireOperator(oid);
      else if (await Pickup.exists({ [key]: v.id }))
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
        const changes = { ...common, phone: phone.parse(v.phone) };
        if (!common.active) await retireOperator(target, changes);
        else
          await users.updateOne(
            { _id: target, role: "operator" },
            { $set: changes },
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
function schedule(v: any) {
  const date = z.iso.date().parse(v.date);
  check(
    date >= new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10),
    "Choose today or later",
  );
  return {
    date,
    slot: z.enum(["08:00–11:00", "11:00–14:00", "14:00–17:00"]).parse(v.slot),
  };
}
app.post("/api/requests", only("customer"), async (req, res) => {
  const v = req.body;
  const selected = z
    .array(
      z.object({
        id,
        estimated: positive,
        price: positive,
        note: optional,
        photo: image,
      }),
    )
    .min(1)
    .max(50)
    .parse(v.items);
  check(
    new Set(selected.map((i) => i.id)).size === selected.length,
    "Duplicate material",
  );
  const items = await Promise.all(
    selected.map(async (i) => {
      const cat = await active("categories", i.id);
      check(cat.price === i.price, "Price changed. Refresh your quote.");
      return { ...i, ...cat, processing: "PENDING" };
    }),
  );
  const r = new Pickup({
    number: "LK-" + new ObjectId().toHexString().toUpperCase(),
    customer: res.locals.user,
    area: await active("areas", v.area),
    address: str.parse(v.address),
    instructions: optional.parse(v.instructions),
    ...schedule(v),
    items,
    estimated: fee(items, "estimated"),
  });
  check(
    r.estimated! <= maxFee,
    "Split this pickup into smaller requests. The maximum fee is ৳999,999.99",
  );
  await save(r, "REQUESTED");
  res.status(201).json({ id: r.id });
});
app.post("/api/requests/:id/:action", async (req, res) => {
  const u = res.locals.user,
    v = req.body;
  const r = await Pickup.findOne({ _id: id.parse(req.params.id), ...scope(u) });
  check(r, "Request unavailable", 404);
  const early = ["REQUESTED", "APPROVED", "SCHEDULED"].includes(r.status!);
  const op = u.role === "operator",
    admin = u.role === "admin";
  let next: string;
  switch (req.params.action) {
    case "cancel":
      check(!op && early);
      next = "CANCELLED";
      break;
    case "reject":
      check(admin && early);
      r.reason = str.parse(v.reason);
      next = "REJECTED";
      break;
    case "assign": {
      check(admin && early);
      const operator = await users.findOne({
        _id: new ObjectId(id.parse(v.operator)),
        role: "operator",
        active: true,
      });
      check(operator, "Choose an active operator");
      r.operator = person(operator);
      r.scheduled = undefined;
      r.time = undefined;
      next = "APPROVED";
      break;
    }
    case "schedule": {
      check(op && r.status === "APPROVED");
      const sched = schedule(v);
      r.scheduled = sched.date;
      r.time = sched.slot;
      next = "SCHEDULED";
      break;
    }
    case "collect":
      check(op && r.status === "SCHEDULED");
      for (const item of r.items) item.actual = positive.parse(v[item.id]);
      r.markModified("items");
      r.proof = image.parse(v.proof);
      r.notes = optional.parse(v.notes);
      r.collectedAt = new Date();
      applyWeightPricing(r);
      r.final = fee(r.items, "actual");
      check(
        r.final <= maxFee,
        "The maximum fee is ৳999,999.99. Check the weights before collection.",
      );
      next = "COLLECTED";
      break;
    case "confirm":
      check(op && r.status === "COLLECTED");
      applyWeightPricing(r);
      next = "AWAITING_PAYMENT";
      break;
    case "process": {
      check(op && r.status === "PAID" && r.payment === "PAID");
      const item = r.items.find((i) => i.id === v.item);
      check(item && item.processing === "PENDING");
      const recycled = weight.parse(v.recycled),
        residual = weight.parse(v.residual);
      check(
        units(recycled) + units(residual) === units(item.actual),
        "Weights must balance",
      );
      Object.assign(item, {
        recycled,
        residual,
        center: v.center ? (await active("centers", v.center)).name : undefined,
        centerId: v.center || undefined,
        remarks: optional.parse(v.remarks),
        processing: "PROCESSED",
      });
      r.markModified("items");
      next = "PAID";
      break;
    }
    case "complete":
      check(
        op &&
          r.status === "PAID" &&
          r.items.every((i) => i.processing === "PROCESSED"),
      );
      next = "COMPLETED";
      break;
    default:
      throw Object.assign(Error("Action unavailable"), { status: 404 });
  }
  await save(
    r,
    next,
    r.reason ||
      (req.params.action === "process"
        ? "Sorting updated"
        : req.params.action === "assign"
          ? "Assigned to " + r.operator.name
          : req.params.action === "schedule"
            ? r.scheduled + " " + r.time
            : ""),
  );
  res.json({ ok: true });
});
app.use(errors);
