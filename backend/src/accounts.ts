import express from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { verifyPassword } from "better-auth/crypto";
import { rateLimit } from "express-rate-limit";
import { only, provision } from "./auth.js";
import { Pickup, users, db, alerts, id, str, phone, check } from "./db.js";

export const accounts = express.Router();
accounts.post(
  "/api/manage/accounts",
  only("admin"),
  rateLimit({
    limit: 15,
    windowMs: 60000,
    keyGenerator: (_, res) => res.locals.user.id,
  }),
  async (req, res) => {
    const input = z
      .object({
        action: z.enum(["create", "update", "remove"]),
        role: z.enum(["customer", "admin"]),
        id: id.optional(),
        currentPassword: z.string().max(128).optional(),
      })
      .parse(req.body);
    const actor = new ObjectId(res.locals.user.id);
    const { role, action } = input;
    if (role === "admin") {
      const credential = await db
        .collection("account")
        .findOne({ userId: actor, providerId: "credential" });
      check(
        credential?.password &&
          input.currentPassword &&
          (await verifyPassword({
            hash: credential.password,
            password: input.currentPassword,
          })),
        "Confirm your current administrator password",
        403,
      );
    }
    if (action === "create") {
      check(!input.id);
      await provision(req.body, role);
      return res.json({ ok: true });
    }
    const target = new ObjectId(id.parse(input.id));
    check(!target.equals(actor), "Use Profile to update your own account", 409);
    const filter = { _id: target, role };
    await Pickup.db.transaction(async (session) => {
      // Serialize changes between two admins so neither can remove the last active admin.
      if (role === "admin") {
        const authorized = await users.updateOne(
          { _id: actor, role: "admin", active: { $ne: false } },
          { $inc: { directoryRevision: 1 } },
          { session },
        );
        check(authorized.matchedCount, "Administrator unavailable", 403);
      }
      const account = await users.findOne(filter, { session });
      check(account, "Account unavailable", 404);
      const remove = action === "remove";
      const active =
        !remove && z.enum(["true", "false"]).parse(req.body.active) === "true";
      const changes = remove
        ? {}
        : {
            name: str.parse(req.body.name),
            phone: phone.parse(req.body.phone),
          };
      const history = role === "customer" ? { "customer.id": input.id } : null;
      if (!active && history) {
        check(
          !(await Pickup.exists({
            ...history,
            status: { $nin: ["CANCELLED", "REJECTED", "COMPLETED"] },
          }).session(session)),
          "Finish or cancel open pickups before deactivation",
          409,
        );
      }
      if (!active)
        await db
          .collection("session")
          .deleteMany({ userId: target }, { session });
      if (
        remove &&
        !(history && (await Pickup.exists(history).session(session)))
      ) {
        await users.deleteOne(filter, { session });
        await db
          .collection("account")
          .deleteMany({ userId: target }, { session });
        await alerts.deleteMany({ recipient: input.id }, { session });
      } else {
        await users.updateOne(
          filter,
          { $set: { ...changes, active } },
          { session },
        );
      }
    });
    res.json({ ok: true });
  },
);
