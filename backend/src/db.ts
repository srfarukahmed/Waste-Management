import "dotenv/config";
import mongoose, { Schema } from "mongoose";
import { z } from "zod";
import type { Request, Response, NextFunction } from "express";
export function env(key: string) {
  const v = process.env[key];
  if (!v) throw Error("Missing " + key);
  return v;
}
export const origin = env("APP_URL");
export const connection = mongoose.connect(env("MONGODB_URI"), {
  autoIndex: true,
  maxPoolSize: 10,
});
await connection;
export const db = mongoose.connection.db!;
export const users = db.collection("user");
export const records = db.collection("catalog");
export const alerts = db.collection("notifications");
const mixed = Schema.Types.Mixed;
const schema = new Schema(
  {
    number: { type: String, unique: true, required: true },
    customer: mixed,
    operator: mixed,
    area: mixed,
    address: String,
    instructions: String,
    date: String,
    slot: String,
    scheduled: String,
    time: String,
    status: {
      type: String,
      enum: [
        "REQUESTED",
        "APPROVED",
        "SCHEDULED",
        "COLLECTED",
        "AWAITING_PAYMENT",
        "PAID",
        "COMPLETED",
        "CANCELLED",
        "REJECTED",
      ],
      default: "REQUESTED",
    },
    payment: {
      type: String,
      enum: ["UNPAID", "PENDING", "FAILED", "PAID"],
      default: "UNPAID",
    },
    items: [mixed],
    history: [mixed],
    transactions: [mixed],
    minimumFee: Number,
    minimumAcceptedAt: Date,
    estimated: Number,
    final: Number,
    collectedAt: Date,
    notes: String,
    proof: String,
    reason: String,
    checkout: String,
    checkoutGroup: { type: [String], default: undefined },
    currency: { type: String, default: "bdt" },
    attempt: { type: Number, default: 0 },
    paidAt: Date,
  },
  { timestamps: true, optimisticConcurrency: true, toJSON: { virtuals: true } },
);
schema.index({ "customer.id": 1, createdAt: -1 });
schema.index({ "operator.id": 1, status: 1 });
schema.index({ "transactions.id": 1 }, { unique: true, sparse: true });
export const Pickup = mongoose.model("Pickup", schema);
await Promise.all([
  Pickup.init(),
  users.createIndex({ email: 1 }, { unique: true }),
  records.createIndex({ kind: 1, name: 1, city: 1 }, { unique: true }),
  alerts.createIndex({ recipient: 1, at: -1 }),
]);
export function check(
  ok: unknown,
  message = "Invalid operation",
  status = 400,
): asserts ok {
  if (!ok) throw Object.assign(Error(message), { status });
}
export const id = z.string().regex(/^[0-9a-f]{24}$/);
export const str = z.string().trim().min(1).max(500);
export const phone = z
  .string()
  .trim()
  .regex(/^[+0-9 ()-]{7,20}$/)
  .refine((x) => x.replace(/\D/g, "").length >= 7);
export const optional = z.string().trim().max(1000).optional().default("");
export const localImages =
  (process.env.DEMO_IMAGES === "1" && origin.startsWith("http://localhost:")) ||
  process.env.IMAGE_STORAGE === "mongodb";
export const photo = z
  .string()
  .url()
  .refine(
    (x) =>
      (localImages &&
        x.startsWith(origin + "/api/images/") &&
        id.safeParse(x.split("/").pop()).success) ||
      x.startsWith(
        "https://res.cloudinary.com/" +
          process.env.CLOUDINARY_CLOUD_NAME +
          "/image/upload/",
      ),
  );
export const image = photo.or(z.literal("")).optional().default("");
export const weight = z
  .union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number()])
  .transform(Number)
  .pipe(
    z
      .number()
      .min(0)
      .max(100000)
      .refine((x) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-7),
  );
export const positive = weight.refine((x) => x > 0);
export const units = (x: number) => Math.round(x * 100);
export const maxFee = 999999.99;
export const fee = (items: any[], key: string) =>
  Math.round(
    items.reduce((s, i) => s + units(i.price) * units(i[key]), 0) / 100,
  ) / 100;
// Quote legacy bookings without rewriting the database during dashboard reads.
// Never change the amount of a reserved checkout or a historical receipt.
export function applyWeightPricing(r: InstanceType<typeof Pickup>) {
  if (
    r.minimumFee == null ||
    r.checkout ||
    r.checkoutGroup ||
    r.payment === "PAID" ||
    r.payment === "PENDING" ||
    !["REQUESTED", "APPROVED", "SCHEDULED", "COLLECTED", "AWAITING_PAYMENT"].includes(r.status!)
  )
    return;
  r.estimated = fee(r.items, "estimated");
  if (r.final != null) r.final = fee(r.items, "actual");
  r.minimumFee = undefined;
  r.minimumAcceptedAt = undefined;
}
export function person(x: any) {
  return {
    id: String(x._id),
    name: x.name,
    email: x.email,
    phone: x.phone,
    image: x.image,
    role: x.role,
    active: x.active !== false,
  };
}
export function entry(x: any) {
  const { _id, ...rest } = x;
  return { ...rest, id: String(_id) };
}
export function scope(u: any) {
  return u.role === "admin" ? {} : { [u.role + ".id"]: u.id };
}
export async function save(
  r: InstanceType<typeof Pickup>,
  status: string,
  detail = "",
  existing?: mongoose.ClientSession,
) {
  r.status = status as typeof r.status;
  if (r.history.at(-1)?.status !== status)
    r.history.push({ status, at: new Date() });
  const persist = async (session: mongoose.ClientSession) => {
    if (status === "REQUESTED") {
      const customer = await users.updateOne(
        {
          _id: new mongoose.Types.ObjectId(r.customer.id),
          role: "customer",
          active: { $ne: false },
        },
        { $inc: { bookingRevision: 1 } },
        { session },
      );
      check(customer.matchedCount, "Customer unavailable", 409);
    }
    if (status === "APPROVED") {
      // Serialize assignment against operator retirement on the same user document.
      const lock = await users.updateOne(
        {
          _id: new mongoose.Types.ObjectId(r.operator.id),
          role: "operator",
          active: true,
        },
        { $inc: { assignmentRevision: 1 } },
        { session },
      );
      check(lock.matchedCount, "Choose an active operator", 409);
    }
    await r.save({ session });
    const admins = await users.find({ role: "admin" }, { session }).toArray();
    const recipients = [
      ...admins.map((x) => String(x._id)),
      r.customer.id,
      r.operator?.id,
    ].filter(Boolean);
    await alerts.insertMany(
      recipients.map((recipient) => ({
        recipient,
        id: r.id,
        text: [
          r.number,
          detail === "Sorting updated" || detail.startsWith("Card declined")
            ? ""
            : status,
          detail,
        ]
          .filter(Boolean)
          .join(" "),
        at: new Date(),
      })),
      { session },
    );
  };
  if (existing) await persist(existing);
  else await mongoose.connection.transaction(persist);
}
export function errors(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof z.ZodError)
    return res.status(400).json({
      message:
        "Invalid " +
        (err.issues[0].path.join(".") || "input") +
        " · " +
        err.issues[0].message,
    });
  if (err.code === 11000 || err.name === "VersionError")
    return res
      .status(409)
      .json({ message: "Duplicate or updated record. Refresh and retry." });
  if (err.code === "LIMIT_FILE_SIZE")
    return res.status(413).json({ message: "File exceeds 5 MB" });
  const code = Number(err.status) || 500;
  if (code >= 500) console.error(err.name, err.code || "service error");
  res.status(code >= 400 && code < 600 ? code : 500).json({
    message:
      code < 500 ? err.message : "Service unavailable. Please try again.",
  });
}
