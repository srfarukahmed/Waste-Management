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
    estimated: Number,
    final: Number,
    collectedAt: Date,
    notes: String,
    proof: String,
    reason: String,
    checkout: String,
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
