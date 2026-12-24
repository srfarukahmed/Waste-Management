import { createHmac } from "node:crypto";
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

  async function reconcile(s: Stripe.Checkout.Session) {
    const r = await Pickup.findOne({ checkout: s.id });
    if (!r || r.status !== "AWAITING_PAYMENT") return;
    check(
      s.metadata?.request === r.id &&
        s.metadata?.customer === r.customer.id &&
        s.currency === r.currency &&
        s.livemode !== true &&
        s.amount_total === units(r.final!) &&
        s.mode === "payment",
      "Checkout mismatch",
    );
    if (s.status === "complete" && s.payment_status === "paid") {
      check(typeof s.payment_intent === "string");
      r.payment = "PAID";
      r.paidAt = new Date();
      r.transactions.push({
        id: s.payment_intent,
        amount: r.final,
        at: r.paidAt,
        status: "PAID",
        method: "Stripe test card",
      });
      await save(r, "PAID");
    } else if (s.status === "expired") {
      r.payment = "FAILED";
      r.transactions.push({
        id: s.id,
        amount: r.final,
        at: new Date(),
        status: "FAILED",
        method: "Stripe test card",
      });
      r.checkout = undefined;
      r.attempt++;
      await r.save();
    }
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
          const r = await Pickup.findOne({
            _id: request,
            "customer.id": customer,
            status: "AWAITING_PAYMENT",
            checkout: { $type: "string" },
          });
          if (
            r &&
            String(r.attempt) === attempt &&
            intent.amount === units(r.final!) &&
            intent.currency === r.currency &&
            !r.transactions.some((t) => t.id === event.id)
          ) {
            r.transactions.push({
              id: event.id,
              amount: r.final,
              at: new Date(event.created * 1000),
              status: "FAILED",
              method: "Stripe test card · declined",
            });
            r.payment = "FAILED";
            await save(r, "AWAITING_PAYMENT", "Card declined · retry checkout");
          }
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
        r && r.status === "AWAITING_PAYMENT" && r.final && r.payment !== "PAID",
        "Payment unavailable",
      );
      const minimumApplies =
        r.minimumFee != null && fee(r.items, "actual") < r.minimumFee;
      if (minimumApplies && !r.minimumAcceptedAt) {
        check(
          !req.body?.result &&
            req.body?.minimumConsent === String(r.minimumFee),
          "Confirm the minimum pickup charge before continuing",
          400,
        );
        r.minimumAcceptedAt = new Date();
      }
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
      const s = await client.checkout.sessions
        .create(
          {
            mode: "payment",
            allowed_payment_method_types: ["card"],
            metadata: { request: r.id, customer: r.customer.id },
            payment_intent_data: {
              metadata: {
                request: r.id,
                customer: r.customer.id,
                attempt: String(r.attempt),
              },
            },
            line_items: [
              {
                quantity: 1,
                price_data: {
                  unit_amount: units(r.final),
                  currency: r.currency,
                  product_data: { name: "Collection " + r.number },
                },
              },
            ],
            success_url: back + "?result=returned",
            cancel_url: back + "?result=cancelled&cancel_ref=" + cancelRef,
          },
          { idempotencyKey: r.id + "-" + r.attempt },
        )
        .catch((error: unknown) => {
          const failure = error as { code?: string; message?: string };
          if (failure?.code === "amount_too_small")
            throw Object.assign(
              Error(
                "The bill is below Stripe’s minimum. No payment was taken. Please contact support.",
              ),
              { status: 422 },
            );
          if (
            failure?.message?.includes("allowed_payment_method_types") &&
            failure.message.includes("invalid")
          )
            throw Object.assign(
              Error(
                "Stripe cannot accept card payments for this bill. No payment was taken. Please contact support.",
              ),
              { status: 422 },
            );
          throw error;
        });
      r.payment = "PENDING";
      r.checkout = s.id;
      await r.save();
      res.json({ url: s.url });
    },
  );
  billing.use(errors);
  return billing;
}
export const billing = createBilling();
