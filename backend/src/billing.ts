import { createHmac } from "node:crypto";
import { z } from "zod";
import Stripe from "stripe";
import express from "express";
import { protect, only } from "./auth.js";
import {
  Pickup,
  env,
  check,
  errors,
  origin,
  units,
  fee,
  id,
  save,
} from "./db.js";

export function createBilling(
  stripe = () => {
    check(
      /^(?:rk|sk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "") &&
        process.env.STRIPE_WEBHOOK_SECRET,
      "Stripe test checkout is not connected. You have not been charged.",
      409,
    );
    return new Stripe(env("STRIPE_SECRET_KEY"));
  },
) {
  const billing = express();

  type Bill = InstanceType<typeof Pickup>;
  const total = (rows: Bill[]) => rows.reduce((n, r) => n + units(r.final!), 0);
  function ordered(rows: Bill[], ids: string[]) {
    const result = ids.map((key) => rows.find((row) => row.id === key));
    check(
      rows.length === ids.length && result.every(Boolean),
      "Checkout selection changed",
      409,
    );
    return result as Bill[];
  }
  // Stripe has one transaction per checkout. Each pickup stores its own allocation.
  const allocation = (key: string, r: Bill, i: number) =>
    i === 0 ? key : key + "_" + r.id;
  async function reconcile(s: Stripe.Checkout.Session) {
    await Pickup.db.transaction(async (session) => {
      const rows = await Pickup.find({
        checkout: s.id,
        status: "AWAITING_PAYMENT",
      }).session(session);
      if (!rows.length) return;
      const bills = ordered(rows, rows[0].checkoutGroup ?? [rows[0].id]);
      const amount = total(bills);
      check(
        s.metadata?.request === bills[0].id &&
          s.livemode === false &&
          s.amount_total === amount &&
          s.mode === "payment" &&
          bills.every(
            (r) =>
              r.customer.id === s.metadata?.customer &&
              r.currency === s.currency &&
              r.payment !== "PAID",
          ),
        "Checkout mismatch",
      );
      const free = amount === 0;
      const complete =
        s.status === "complete" &&
        (free
          ? s.payment_status === "paid" ||
            s.payment_status === "no_payment_required"
          : s.payment_status === "paid");
      if (!complete && s.status !== "expired") return;
      const key = complete && !free ? s.payment_intent : s.id;
      check(typeof key === "string" && key.length > 0);
      const at = new Date();
      for (const [index, r] of bills.entries()) {
        r.payment = complete ? "PAID" : "FAILED";
        r.transactions.push({
          id: allocation(key, r, index),
          gatewayId: key,
          amount: r.final,
          at,
          status: r.payment,
          method: free
            ? "Stripe · no charge"
            : bills.length > 1
              ? "Stripe test card · combined"
              : "Stripe test card",
        });
        r.checkoutGroup = undefined;
        if (complete) {
          r.paidAt = at;
          await save(r, "PAID", free ? "No charge" : "", session);
        } else {
          r.checkout = undefined;
          r.attempt++;
          await r.save({ session });
        }
      }
    });
  }
  billing.post(
    "/api/stripe/webhook",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      const client = stripe();
      let event: Stripe.Event;
      try {
        event = client.webhooks.constructEvent(
          req.body,
          req.get("stripe-signature") || "",
          env("STRIPE_WEBHOOK_SECRET"),
        );
      } catch {
        return res.sendStatus(400);
      }
      if (event.type === "payment_intent.payment_failed") {
        // A decline can be retried inside the same Checkout session. Keep it open.
        const intent = event.data.object;
        const { request, customer, attempt } = intent.metadata;
        if (
          !event.livemode &&
          !intent.livemode &&
          id.safeParse(request).success &&
          customer &&
          attempt
        ) {
          await Pickup.db.transaction(async (session) => {
            const head = await Pickup.findOne({
              _id: request,
              "customer.id": customer,
              status: "AWAITING_PAYMENT",
              checkout: { $type: "string" },
            }).session(session);
            if (
              !head ||
              String(head.attempt) !== attempt ||
              head.currency !== intent.currency
            )
              return;
            const rows = await Pickup.find({
              checkout: head.checkout,
              status: "AWAITING_PAYMENT",
              "customer.id": customer,
            }).session(session);
            const bills = ordered(rows, head.checkoutGroup ?? [head.id]);
            if (total(bills) !== intent.amount) return;
            for (const [index, r] of bills.entries()) {
              const key = allocation(event.id, r, index);
              if (r.transactions.some((t) => t.id === key)) continue;
              r.transactions.push({
                id: key,
                gatewayId: event.id,
                amount: r.final,
                at: new Date(event.created * 1000),
                status: "FAILED",
                method: "Stripe test card · declined",
              });
              r.payment = "FAILED";
              await save(
                r,
                "AWAITING_PAYMENT",
                "Card declined · retry checkout",
                session,
              );
            }
          });
        }
      }
      if (
        event.type === "checkout.session.completed" ||
        event.type === "checkout.session.expired"
      ) {
        const session = await client.checkout.sessions.retrieve(
          event.data.object.id,
        );
        await reconcile(session);
      }
      res.json({ received: true });
    },
  );
  billing.post(
    "/api/requests/:id/pay",
    protect,
    only("customer"),
    express.json(),
    async (req, res) => {
      const r = await Pickup.findOne({
        _id: id.parse(req.params.id),
        "customer.id": res.locals.user.id,
      });
      // A signed webhook can settle the pickup before the browser returns.
      if (r?.payment === "PAID" && req.body?.result === "returned")
        return res.json({ url: origin + "/dashboard/requests/" + r.id });
      check(
        r &&
          r.status === "AWAITING_PAYMENT" &&
          r.final != null &&
          r.payment !== "PAID",
        "Payment unavailable",
      );
      const client = stripe(),
        back = origin + "/dashboard/requests/" + r.id;
      // Stable across retries of the same Stripe idempotency key, distinct after expiry.
      const cancelRef = createHmac("sha256", env("BETTER_AUTH_SECRET"))
        .update("checkout-cancel:" + r.id + ":" + r.attempt)
        .digest("base64url");
      if (r.checkout) {
        let s = await client.checkout.sessions.retrieve(r.checkout);
        if (
          req.body.result === "cancelled" &&
          (req.body.sessionId === s.id || req.body.cancelRef === cancelRef) &&
          s.status === "open"
        )
          s = await client.checkout.sessions.expire(s.id);
        await reconcile(s);
        if (s.status === "expired" && !req.body.result)
          return res.json({ url: back + "?result=expired" });
        return res.json({ url: s.status === "open" ? s.url : back });
      }
      if (req.body.result) return res.json({ url: back });
      const extra = z
        .array(id)
        .max(49)
        .parse(req.body.additional ?? []);
      const ids = r.checkoutGroup ?? [r.id, ...extra.sort()];
      check(new Set(ids).size === ids.length, "Duplicate pickup");
      const head = ids[0];
      // Reserve all selected bills before contacting Stripe. Retries use the same
      // owner, order and idempotency key even after a lost gateway response.
      const bills = await Pickup.db.transaction(async (session) => {
        const rows = await Pickup.find({
          _id: { $in: ids },
          "customer.id": r.customer.id,
          status: "AWAITING_PAYMENT",
          payment: { $ne: "PAID" },
          currency: r.currency,
        }).session(session);
        const selected = ordered(rows, ids);
        for (const bill of selected) {
          check(
            !bill.checkout &&
              bill.final != null &&
              (ids.length === 1 || bill.final > 0),
            "Bill unavailable. Refresh and retry.",
            409,
          );
          check(
            JSON.stringify(bill.checkoutGroup) ===
              JSON.stringify(r.checkoutGroup) &&
              (bill.id !== r.id || bill.attempt === r.attempt),
            "Checkout changed. Refresh and retry.",
            409,
          );
          if (
            bill.minimumFee != null &&
            fee(bill.items, "actual") < bill.minimumFee &&
            !bill.minimumAcceptedAt
          ) {
            check(
              bill.id === r.id &&
                req.body.minimumConsent === String(bill.minimumFee),
              "Confirm the minimum pickup charge on this bill first",
              400,
            );
          }
          if (!bill.checkoutGroup) {
            bill.checkoutGroup = ids;
            await bill.save({ session });
          }
        }
        return selected;
      });
      const leader = bills[0];
      const returnPath = origin + "/dashboard/requests/" + head;
      const reference = createHmac("sha256", env("BETTER_AUTH_SECRET"))
        .update("checkout-cancel:" + head + ":" + leader.attempt)
        .digest("base64url");
      const s = await client.checkout.sessions
        .create(
          {
            mode: "payment",
            ...(total(bills) > 0
              ? {
                  allowed_payment_method_types: ["card" as const],
                  payment_intent_data: {
                    metadata: {
                      request: head,
                      customer: r.customer.id,
                      attempt: String(leader.attempt),
                    },
                  },
                }
              : {}),
            metadata: { request: head, customer: r.customer.id },
            line_items: bills.map((bill) => ({
              quantity: 1,
              price_data: {
                unit_amount: units(bill.final!),
                currency: bill.currency,
                product_data: { name: "Collection " + bill.number },
              },
            })),
            success_url: returnPath + "?result=returned",
            cancel_url:
              returnPath + "?result=cancelled&cancel_ref=" + reference,
          },
          { idempotencyKey: head + "-" + leader.attempt },
        )
        .catch(async (error: unknown) => {
          const failure = error as { code?: string; message?: string };
          // Only definitive refusals release the reservation. Network errors
          // must retry the same Stripe idempotency key.
          if (
            failure?.code === "amount_too_small" ||
            (failure?.message?.includes("allowed_payment_method_types") &&
              failure.message.includes("invalid")) ||
            (error as { type?: string })?.type === "StripeInvalidRequestError"
          ) {
            await Pickup.db.transaction(async (session) => {
              const active = await Pickup.findOne({
                _id: head,
                attempt: leader.attempt,
                checkoutGroup: ids,
                checkout: { $exists: false },
              }).session(session);
              if (active)
                await Pickup.updateMany(
                  {
                    _id: { $in: ids },
                    checkoutGroup: ids,
                    checkout: { $exists: false },
                  },
                  {
                    $unset: { checkoutGroup: 1 },
                    $inc: { attempt: 1, __v: 1 },
                  },
                  { session },
                );
            });
          }
          if (failure?.code === "amount_too_small")
            throw Object.assign(
              Error(
                "The bill is below Stripe’s minimum. No charge. Add another unpaid pickup or wait for your next bill.",
              ),
              { status: 422 },
            );
          if (
            failure?.message?.includes("allowed_payment_method_types") &&
            failure.message.includes("invalid")
          )
            throw Object.assign(
              Error(
                "Stripe cannot accept card payments for this bill. No charge. Try combining unpaid bills or contact support.",
              ),
              { status: 422 },
            );
          throw error;
        });
      await Pickup.db.transaction(async (session) => {
        for (const bill of bills) {
          const row = await Pickup.findOne({
            _id: bill.id,
            attempt: bill.attempt,
            checkoutGroup: ids,
            status: "AWAITING_PAYMENT",
          }).session(session);
          check(
            row && (!row.checkout || row.checkout === s.id),
            "Checkout changed",
            409,
          );
          if (row.checkout) continue;
          if (
            row.minimumFee != null &&
            fee(row.items, "actual") < row.minimumFee
          )
            row.minimumAcceptedAt = new Date();
          row.payment = "PENDING";
          row.checkout = s.id;
          await row.save({ session });
        }
      });
      res.json({ url: s.url });
    },
  );
  billing.use(errors);
  return billing;
}
export const billing = createBilling();
