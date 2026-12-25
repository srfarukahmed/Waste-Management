import Stripe from "stripe";
import sharp from "sharp";
import test from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { gateway } from "../src/gateway.js";
test("Three roles, protected ownership, pricing, payment replay and recycling", async (t) => {
  const mongo = await MongoMemoryReplSet.create({
    binary: { version: "8.0.12" },
    replSet: { count: 1 },
  });
  t.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  const app = "http://localhost:" + (process.env.TEST_WEB_PORT || 3000);
  Object.assign(process.env, {
    GEMINI_API_KEY: "",
    APP_URL: app,
    DEMO_IMAGES: "1",
    CLOUDINARY_API_SECRET: "",
    STRIPE_SECRET_KEY: "sk_test_fixture",
    STRIPE_WEBHOOK_SECRET: "whsec_fixture",
    MONGODB_URI: mongo.getUri("test"),
    BETTER_AUTH_SECRET: randomBytes(40).toString("hex"),
    CLOUDINARY_CLOUD_NAME: "test",
  });
  const { identity, provision } = await import("../src/auth.js");
  const { operations } = await import("../src/operations.js");
  const { createBilling } = await import("../src/billing.js");
  const fixture = new Stripe("sk_test_fixture");
  let checkoutError = "";
  let cancelRef = "";
  let session: any,
    attempts = 0;
  const keys = new Set<string>();
  t.mock.method(
    fixture.checkout.sessions,
    "create",
    async (params: any, opts: any) => {
      if (attempts < 3)
        assert.equal(
          params.line_items[0].price_data.unit_amount,
          attempts < 2 ? 10000 : checkoutError ? 4 : 8000,
        );
      assert.equal(params.line_items[0].price_data.currency, "bdt");
      if (checkoutError)
        throw Object.assign(Error(checkoutError), { code: checkoutError });
      assert.ok(!keys.has(opts.idempotencyKey));
      keys.add(opts.idempotencyKey);
      cancelRef =
        new URL(params.cancel_url).searchParams.get("cancel_ref") || "";
      assert.ok(cancelRef);
      session = {
        id: "cs_" + ++attempts,
        livemode: false,
        intentMetadata: params.payment_intent_data?.metadata,
        metadata: params.metadata,
        mode: "payment",
        amount_total: params.line_items.reduce(
          (n: number, i: any) => n + i.price_data.unit_amount * i.quantity,
          0,
        ),
        currency: "bdt",
        status: "open",
        payment_status: "unpaid",
        url: "https://checkout.example/" + attempts,
      };
      return session;
    },
  );
  t.mock.method(fixture.checkout.sessions, "retrieve", async (key: string) => {
    assert.equal(key, session.id);
    return session;
  });
  t.mock.method(fixture.checkout.sessions, "expire", async (key: string) => {
    assert.equal(key, session.id);
    session.status = "expired";
    return session;
  });
  const billing = createBilling(() => fixture);
  const { integrations, storePreviewImage } =
    await import("../src/integrations.js");
  const { Pickup } = await import("../src/db.js");
  function listen(service: any, port = 0) {
    const s = service.listen(port);
    t.after(() => s.close());
    return "http://127.0.0.1:" + s.address().port;
  }
  const url = listen(
    gateway({
      identity: [listen(identity)],
      operations: [listen(operations), listen(operations)],
      billing: [listen(billing)],
      integrations: [listen(integrations)],
    }),
    process.env.UI_TEST ? Number(process.env.TEST_API_PORT || 4000) : 0,
  );
  const apiIndex = await fetch(url);
  assert.equal(apiIndex.status, 200);
  assert.deepEqual(await apiIndex.json(), {
    name: "ReLoop API",
    links: { health: "/health", catalog: "/api/catalog" },
  });
  const landing = await fetch(url, { headers: { Accept: "text/html" } });
  assert.equal(landing.status, 200);
  assert.match(landing.headers.get("content-type") ?? "", /text\/html/);
  const html = await landing.text();
  assert.ok(html.includes('href="/health"'));
  assert.ok(html.includes('href="/api/catalog"'));
  assert.equal((await fetch(url + "/missing")).status, 404);
  const password = "Local-test-only-1234";
  const account = (name: string) => ({
    name,
    email: name + "@example.com",
    phone: "1234567890",
    password,
  });
  const request = async (
    path: string,
    body?: any,
    token = "",
    cookie = "",
    expected = 200,
  ) => {
    const res = await fetch(url + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        origin: app,
        "content-type": "application/json",
        authorization: "Bearer " + token,
        cookie,
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    assert.equal(
      res.status,
      expected,
      path + " " + res.status + " " + text.slice(0, 150),
    );
    return {
      data: text.startsWith("{") ? JSON.parse(text) : text,
      cookie: res.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    };
  };
  async function login(name: string, register = false) {
    const body = account(name);
    const auth = await request(
      register ? "register" : "auth/sign-in/email",
      register ? { ...body, role: "admin" } : { email: body.email, password },
    );
    const { token } = (await request("auth/token", undefined, "", auth.cookie))
      .data;
    return async (path: string, v?: any, status = 200) =>
      (await request(path, v, token, "", status)).data;
  }
  async function webhook(status: number, valid = true) {
    const payload = JSON.stringify({
      id: "evt_1",
      type: "checkout.session.completed",
      data: { object: { id: session.id } },
    });
    const signature = fixture.webhooks.generateTestHeaderString({
      payload,
      secret: valid ? "whsec_fixture" : "wrong",
    });
    const result = await fetch(url + "/api/stripe/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": signature,
      },
      body: payload,
    });
    assert.equal(result.status, status);
  }
  await provision(account("admin"), "admin");
  const admin = await login("admin"),
    customer = await login("customer", true),
    other = await login("other", true);
  assert.equal((await customer("me")).role, "customer");
  const directory = async () => (await admin("dashboard")).directory;
  const manage = "manage/accounts";
  assert.equal((await customer("dashboard")).directory, undefined);
  await customer(manage, { action: "create", role: "admin" }, 403);
  const root = (await admin("me")).id;
  await admin(
    manage,
    { action: "remove", role: "admin", id: root, currentPassword: password },
    409,
  );
  await admin(
    manage,
    {
      action: "create",
      role: "admin",
      ...account("staff"),
      currentPassword: "invalid-password",
    },
    403,
  );
  for (const role of ["customer", "admin"]) {
    const base = { role, currentPassword: password };
    await admin(manage, { ...base, action: "create", ...account("staff") });
    const added = (await directory()).find((p: any) => p.name === "staff");
    assert.equal(added.role, role);
    assert.equal(added.password, undefined);
    const temporary = await login("staff");
    const target = { ...base, id: added.id };
    await admin(manage, {
      ...target,
      action: "update",
      name: "Edited",
      phone: "01700000000",
      active: "false",
    });
    await temporary("me", undefined, 401);
    await admin(manage, {
      ...target,
      action: "update",
      name: "Edited",
      phone: "01700000000",
      active: "true",
    });
    assert.equal(
      (await directory()).find((p: any) => p.id === added.id).phone,
      "01700000000",
    );
    await admin(manage, { ...target, action: "remove" });
    assert.ok(!(await directory()).some((p: any) => p.id === added.id));
  }
  await request("dashboard", undefined, "", "", 401);
  await request(
    "register",
    { ...account("invalid"), phone: "-------" },
    "",
    "",
    400,
  );
  await request("register", { ...account("bad"), name: "  " }, "", "", 400);
  await request("register", account("customer"), "", "", 422);
  await customer("manage/operators", account("hacker"), 403);
  const create = async (kind: string, v: any) =>
    admin("manage/" + kind, { active: "true", description: "Test", ...v });
  await create("operators", account("crew"));
  await create("operators", account("second"));
  const crew = await login("crew"),
    second = await login("second");
  await create("areas", { name: "North", city: "Testville" });
  await create("centers", { name: "Mill", city: "Testville" });
  for (const name of ["Paper", "Metal"])
    await create("categories", {
      name,
      image: await storePreviewImage(
        await sharp({
          create: { width: 60, height: 60, channels: 3, background: "green" },
        })
          .webp()
          .toBuffer(),
      ),
      examples: "Test",
      price: 20,
    });
  const data = await admin("dashboard");
  const [a, b] = data.categories,
    operator = (await crew("me")).id;
  const date = "2099-08-08",
    slot = "08:00–11:00";
  const quote = await request("assistant", {
    messages: [{ role: "user", text: "৩ কেজি কাগজ" }],
  });
  assert.ok(quote.data.text.includes("3 kg ≈ ৳60.00"));
  const booking = {
    date,
    slot,
    address: "1 Test St",
    area: data.areas[0].id,
    items: [a, b].map((x) => ({ id: x.id, estimated: 2, price: 20 })),
  };
  await customer(
    "requests",
    { ...booking, items: [{ ...booking.items[0], price: 0.1 }] },
    400,
  );
  await customer(
    "requests",
    { ...booking, items: [booking.items[0], booking.items[0]] },
    400,
  );
  await create("areas", { ...data.areas[0], active: "false" });
  await customer("requests", booking, 400);
  await create("areas", { ...data.areas[0], active: "true" });
  const { id } = await customer("requests", booking, 201);
  await admin(
    manage,
    { id: (await customer("me")).id, role: "customer", action: "remove" },
    409,
  );
  const path = "requests/" + id + "/";
  assert.equal((await Pickup.findById(id))!.estimated, 80);
  await customer(path + "access");
  await other(path + "access", undefined, 404);
  await other(path + "cancel", {}, 404);
  await customer(path + "assign", { operator }, 400);
  await crew("manage/areas", {}, 403);
  await crew("requests", booking, 403);
  await customer(path + "reject", { reason: "no" }, 400);
  await admin(path + "assign", { operator });
  assert.ok(
    (await crew("dashboard")).alerts.some(
      (a: any) => a.id === id && a.text.includes("APPROVED"),
    ),
  );
  const disable = async () => {
    await admin("manage/operators/remove", { id: operator }, 409);
    await admin(
      "manage/operators",
      { ...account("crew"), id: operator, active: "false" },
      409,
    );
    await crew("dashboard");
  };
  await disable();
  await second(path + "schedule", { date, slot }, 404);
  await crew(path + "schedule", { date, slot });
  await create("categories", { ...a, active: "true", price: 9 });
  await crew(path + "collect", { [a.id]: -1, [b.id]: 2 }, 400);
  await crew(path + "collect", { [a.id]: 3, [b.id]: 2, final: 1 });
  await customer(path + "cancel", {}, 400);
  await disable();
  await crew(path + "confirm", {});
  await disable();
  const r = await Pickup.findById(id);
  assert.equal(r!.final, 100);
  await crew(path + "complete", {}, 400);
  await other(path + "pay", {}, 400);
  await crew(path + "pay", {}, 403);
  await customer(path + "pay", { amount: 1 });
  const failure = JSON.stringify({
    id: "evt_declined",
    type: "payment_intent.payment_failed",
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: "pi_retry",
        livemode: false,
        metadata: session.intentMetadata,
        amount: 10000,
        currency: "bdt",
      },
    },
  });
  async function decline() {
    const signature = fixture.webhooks.generateTestHeaderString({
      payload: failure,
      secret: "whsec_fixture",
    });
    const response = await fetch(url + "/api/stripe/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": signature,
      },
      body: failure,
    });
    assert.equal(response.status, 200);
  }
  await customer(path + "pay", { result: "returned" });
  assert.equal((await Pickup.findById(id))!.payment, "PENDING");
  await customer(path + "pay", { result: "cancelled", sessionId: "stale" });
  assert.equal((await Pickup.findById(id))!.payment, "PENDING");
  await decline();
  await decline();
  const failed = await Pickup.findById(id);
  assert.equal(failed!.payment, "FAILED");
  assert.equal(failed!.transactions.length, 1);
  assert.equal(
    (await customer("dashboard")).alerts.filter((n: any) =>
      n.text.includes("Card declined"),
    ).length,
    1,
  );
  assert.equal((await customer(path + "pay", {})).url, session.url);
  const firstRef = cancelRef;
  await customer(path + "pay", { result: "cancelled", cancelRef });
  assert.equal((await Pickup.findById(id))!.payment, "FAILED");
  await customer(path + "pay", {});
  await customer(path + "pay", {});
  assert.equal(attempts, 2);
  assert.notEqual(cancelRef, firstRef);
  await customer(path + "pay", { result: "cancelled", cancelRef: firstRef });
  assert.equal((await Pickup.findById(id))!.payment, "PENDING");
  Object.assign(session, {
    payment_intent: "pi_test",
    status: "complete",
    payment_status: "paid",
    amount_total: 99,
  });
  await webhook(400, false);
  await webhook(400);
  session.amount_total = 10000;
  await webhook(200);
  await webhook(200);
  await decline();
  await disable();
  const returned = await customer(path + "pay", { result: "returned" });
  assert.ok(returned.url.endsWith("/dashboard/requests/" + id));
  assert.equal(attempts, 2);
  await customer(path + "pay", {}, 400);
  await create("centers", { ...data.centers[0], active: "false" });
  await crew(
    path + "process",
    { item: a.id, recycled: 2, residual: 1, center: data.centers[0].id },
    400,
  );
  await create("centers", { ...data.centers[0], active: "true" });
  await crew(path + "process", { item: a.id, recycled: 2, residual: 2 }, 400);
  await crew(path + "process", {
    item: a.id,
    recycled: 2,
    residual: 1,
    center: data.centers[0].id,
  });
  await crew(path + "complete", {}, 400);
  await crew(path + "process", { item: a.id, recycled: 2, residual: 1 }, 400);
  await crew(path + "process", { item: b.id, recycled: 2, residual: 0 });
  await crew(path + "complete", {});
  const end = await customer("dashboard");
  assert.deepEqual(
    end.requests[0].history.map((h: any) => h.status),
    [
      "REQUESTED",
      "APPROVED",
      "SCHEDULED",
      "COLLECTED",
      "AWAITING_PAYMENT",
      "PAID",
      "COMPLETED",
    ],
  );
  assert.equal(end.requests[0].status, "COMPLETED");
  assert.equal(end.requests[0].transactions.length, 3);
  assert.equal(end.stats["Total paid"], 100);
  assert.equal((await admin("dashboard")).stats["Recycled (kg)"], 4);
  assert.equal((await other("dashboard")).requests.length, 0);
  for (const step of [
    "REQUESTED",
    "APPROVED",
    "SCHEDULED",
    "COLLECTED",
    "AWAITING_PAYMENT",
    "PAID",
    "COMPLETED",
  ])
    assert.equal(
      end.alerts.filter(
        (a: any) => a.id === id && a.text.split(" ")[1] === step,
      ).length,
      1,
    );
  assert.equal((await other("dashboard")).alerts.length, 0);
  const another = await customer(
    "requests",
    { ...booking, items: [booking.items[1]] },
    201,
  );
  await customer("requests/" + another.id + "/cancel", {});
  for (const stage of ["APPROVED", "SCHEDULED"]) {
    const ticket = await customer(
      "requests",
      { ...booking, items: [booking.items[1]] },
      201,
    );
    const base = "requests/" + ticket.id + "/";
    await admin(base + "assign", { operator });
    if (stage === "SCHEDULED") await crew(base + "schedule", { date, slot });
    await customer(base + "cancel", {});
    assert.equal((await Pickup.findById(ticket.id))!.status, "CANCELLED");
    await admin(base + "assign", { operator }, 400);
  }
  const rejected = await customer(
    "requests",
    { ...booking, items: [booking.items[1]] },
    201,
  );
  const review = "requests/" + rejected.id + "/";
  await admin(review + "assign", { operator });
  await admin(review + "assign", { operator: (await second("me")).id });
  const previous = await crew("dashboard");
  assert.ok(previous.alerts.some((n: any) => n.id === rejected.id));
  assert.ok(!previous.requests.some((x: any) => x.id === rejected.id));
  await crew(review + "access", undefined, 404);
  await second(review + "access");
  await crew(review + "schedule", { date, slot }, 404);
  await admin(review + "reject", { reason: "" }, 400);
  await admin(review + "reject", { reason: "Invalid pickup address" });
  assert.equal((await customer("dashboard")).requests[0].status, "REJECTED");
  await customer("profile", {
    name: "Updated customer",
    phone: "1234567890",
    role: "admin",
  });
  assert.equal((await customer("me")).role, "customer");
  await request("auth/sign-up/email", account("rogue"), "", "", 404);
  await request("dashboard", undefined, "invalid", "", 401);
  await admin("manage/categories/remove", { id: a.id });
  assert.equal((await request("catalog")).data.categories.length, 1);
  await admin("manage/operators/remove", { id: operator });
  await crew("dashboard", undefined, 401);
  const auth = await request("auth/sign-in/email", {
    email: "other@example.com",
    password,
  });
  const { token } = (await request("auth/token", undefined, "", auth.cookie))
    .data;
  const jpg = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "green" },
  })
    .jpeg()
    .toBuffer();
  for (const [bytes, status] of [
    [Buffer.from("invalid"), 400],
    [Buffer.alloc(5000001), 413],
    [jpg, 200],
  ] as const) {
    const form = new FormData();
    form.append(
      "image",
      new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }),
      "test.jpg",
    );
    const reply = await fetch(url + "/api/upload", {
      method: "POST",
      body: form,
      headers: { authorization: "Bearer " + token },
    });
    assert.equal(reply.status, status);
    if (status === 200) {
      const { url: photo } = (await reply.json()) as any;
      const saved = await fetch(url + new URL(photo).pathname);
      assert.equal(saved.headers.get("content-type"), "image/webp");
      assert.equal(
        (await sharp(Buffer.from(await saved.arrayBuffer())).metadata()).width,
        16,
      );
      await other("profile", {
        name: "Other",
        phone: "1234567890",
        image: photo,
      });
      assert.equal((await other("me")).image, photo);
      await create("categories", { ...b, active: "true", image: photo });
    }
  }
  const { v2: cloud } = await import("cloudinary");
  const outage = t.mock.method(cloud.uploader, "upload", async () => {
    throw { http_code: 503 };
  });
  process.env.CLOUDINARY_API_SECRET = "fixture";
  process.env.CLOUDINARY_API_KEY = "fixture";
  try {
    const form = new FormData();
    form.append(
      "image",
      new Blob([new Uint8Array(jpg)], { type: "image/jpeg" }),
      "fallback.jpg",
    );
    const reply = await fetch(url + "/api/upload", {
      method: "POST",
      body: form,
      headers: { authorization: "Bearer " + token },
    });
    assert.equal(reply.status, 200);
    assert.equal(outage.mock.callCount(), 1);
    const backup = new URL(((await reply.json()) as { url: string }).url);
    assert.ok(backup.pathname.startsWith("/api/images/"));
    const saved = await fetch(url + backup.pathname);
    assert.equal(saved.headers.get("content-type"), "image/webp");
  } finally {
    outage.mock.restore();
    process.env.CLOUDINARY_API_SECRET = "";
  }
  await request("auth/sign-out", {}, "", auth.cookie);
  await request("dashboard", undefined, token, "", 401);
  await Pickup.updateOne(
    { _id: id },
    { $set: { paidAt: new Date("2025-12-31T18:15:00Z") } },
  );
  const report = (await admin("dashboard")).charts;
  assert.equal(report["Monthly revenue (৳)"][0].name, "2026-01");
  assert.deepEqual(
    report["Sorted waste (kg)"].map((x: any) => x.value),
    [4, 1],
  );
  assert.equal(report["Monthly revenue (৳)"][0].value, 100);
  assert.equal(
    report["Center recovery (kg)"].find((x: any) => x.name === "Mill").value,
    2,
  );
  assert.equal(report["Collections by area"][0].value, 1);
  assert.equal(report["Monthly collection (kg)"][0].value, 5);
  assert.equal(report["Weight by category (kg)"].length, 2);
  // New bookings have no floor. A rejected tiny bill must stay unpaid.
  await create("categories", { ...b, active: "true", price: 2 });
  const tiny = await customer(
    "requests",
    { ...booking, items: [{ id: b.id, estimated: 0.02, price: 2 }] },
    201,
  );
  const tinyPath = "requests/" + tiny.id + "/";
  await admin(tinyPath + "assign", { operator: (await second("me")).id });
  await second(tinyPath + "schedule", { date, slot });
  await second(tinyPath + "collect", { [b.id]: 0.02, final: 1 });
  const small = await Pickup.findById(tiny.id);
  assert.equal(small!.estimated, 0.04);
  assert.equal(small!.final, 0.04);
  assert.equal(small!.items[0].actual, 0.02);
  assert.equal(small!.items[0].price, 2);
  await second(tinyPath + "confirm", {});
  assert.equal((await Pickup.findById(tiny.id))!.status, "AWAITING_PAYMENT");
  assert.equal(small!.minimumFee, undefined);
  for (const reason of [
    "amount_too_small",
    "All types provided in allowed_payment_method_types are invalid",
  ]) {
    checkoutError = reason;
    await customer(tinyPath + "pay", {}, 422);
    const unchanged = await Pickup.findById(tiny.id);
    assert.equal(unchanged!.payment, "UNPAID");
    assert.equal(unchanged!.transactions.length, 0);
    assert.ok(!unchanged!.minimumAcceptedAt);
  }
  checkoutError = "";
  // An old minimum cannot override the saved rate, even after collection.
  const legacy = await customer(
    "requests",
    { ...booking, items: [{ id: b.id, estimated: 0.02, price: 2 }] },
    201,
  );
  await Pickup.updateOne(
    { _id: legacy.id },
    { $set: { minimumFee: 90, estimated: 90 } },
  );
  const legacyPath = "requests/" + legacy.id + "/";
  await admin(legacyPath + "assign", { operator: (await second("me")).id });
  await second(legacyPath + "schedule", { date, slot });
  await second(legacyPath + "collect", { [b.id]: 40 });
  assert.equal((await Pickup.findById(legacy.id))!.final, 80);
  await second(legacyPath + "confirm", {});
  await Pickup.updateOne(
    { _id: legacy.id },
    { $set: { minimumFee: 90, final: 90 } },
  );
  const legacyQuote = (await customer("dashboard")).requests.find(
    (x: any) => x.id === legacy.id,
  );
  assert.equal(legacyQuote.final, 80);
  assert.equal(legacyQuote.minimumFee, undefined);
  assert.equal((await Pickup.findById(legacy.id))!.final, 90);
  await customer(legacyPath + "pay", { minimumConsent: "90" });
  assert.equal((await Pickup.findById(legacy.id))!.final, 80);
  assert.equal(attempts, 3);
  await create("categories", { ...b, active: "true", price: 20 });
  await create("areas", { name: "Temporary", city: "New City" });
  const unused = (await admin("dashboard")).areas.find(
    (x: any) => x.name === "Temporary",
  );
  await admin("manage/areas/remove", { id: unused.id });
  assert.ok(
    !(await admin("dashboard")).areas.some((x: any) => x.id === unused.id),
  );
  await create("operators", account("unused"));
  const op = (await admin("dashboard")).operators.find(
    (x: any) => x.name === "unused",
  );
  await admin("manage/operators/remove", { id: op.id });
  assert.ok(
    !(await admin("dashboard")).operators.some((x: any) => x.id === op.id),
  );
  Object.assign(process.env, {
    GEMINI_MODEL: "test-model",
    GEMINI_API_KEY: "test-fixture",
  });
  const realFetch = globalThis.fetch;
  const stub = t.mock.method(
    globalThis,
    "fetch",
    async (url: any, options: any) => {
      if (!String(url).startsWith("https://generativelanguage.googleapis.com/"))
        return realFetch(url, options);
      const payload = JSON.parse(options.body);
      const prompt = payload.system_instruction.parts[0].text;
      assert.ok(prompt.includes(b.name));
      assert.ok(!prompt.includes('"name":"' + a.name + '"'));
      assert.ok(!prompt.includes(r!.number));
      return payload.contents[0].parts[0].text === "fail"
        ? Response.json({ error: "busy" }, { status: 429 })
        : Response.json({
            candidates: [{ content: { parts: [{ text: "Keep paper dry." }] } }],
          });
    },
  );
  await request("assistant", { messages: [] }, "", "", 400);
  for (const [text, expected] of [
    ["Tell me my last payment amount", "private payment records"],
    ["How much did I pay for my last pickup?", "Dashboard → Payments"],
    ["Where is my paper pickup receipt?", "View details"],
    ["Amar last payment koto?", "Dashboard → Payments"],
    ["আমার শেষ পেমেন্ট কত ছিল?", "ব্যক্তিগত পেমেন্ট"],
    ["আমি কত টাকা দিয়েছি?", "ব্যক্তিগত পেমেন্ট"],
    ["How do I pay my bill?", "Pay Now"],
    ["পেমেন্ট ব্যর্থ হলে কী করব?", "Retry payment"],
    ["Can I combine small bills?", "no surcharge"],
  ]) {
    const { data } = await request("assistant", {
      geminiOptIn: true,
      messages: [{ role: "user", text }],
    });
    assert.equal(data.mode, "guide");
    assert.ok(data.text.includes(expected), text);
    assert.doesNotMatch(data.text, /৳|accepted materials/i);
  }
  const localPayment = await request("assistant", {
    messages: [{ role: "user", text: "Tell me my last payment amount" }],
  });
  assert.match(localPayment.data.text, /Dashboard → Payments/);
  for (const [text, geminiOptIn] of [
    ["Paper", false],
    ["fail", true],
    ["a@example.com", true],
    ["৩ কেজি কাগজ", true],
  ] as const) {
    const answer = await request("assistant", {
      geminiOptIn,
      messages: [{ role: "user", text }],
    });
    assert.equal(answer.data.mode, "guide");
  }
  assert.equal(
    (
      await request("assistant", {
        geminiOptIn: true,
        messages: [
          { role: "user", text: "Recycling?" },
          { role: "model", text: "Which material?" },
          { role: "user", text: "Paper" },
        ],
      })
    ).data.text,
    "Keep paper dry.",
  );
  if (!process.env.UI_TEST) stub.mock.restore();
  if (process.env.UI_TEST) await (await import("./ui.js")).run(legacy.id);
  Object.assign(session, {
    payment_intent: "pi_weight",
    status: "complete",
    payment_status: "paid",
  });
  await webhook(200);
  await webhook(200);
  const paidSmall = await Pickup.findById(legacy.id);
  assert.equal(paidSmall!.payment, "PAID");
  assert.equal(paidSmall!.transactions.length, 1);
  assert.equal(paidSmall!.transactions[0].amount, 80);
  assert.equal((await customer("dashboard")).stats["Total paid"], 180);
  const ready = async (kg: number, price: number, owner = customer) => {
    await create("categories", { ...b, active: "true", price });
    const ticket = await owner(
      "requests",
      { ...booking, items: [{ id: b.id, estimated: kg, price }] },
      201,
    );
    const path = "requests/" + ticket.id + "/";
    await admin(path + "assign", { operator: (await second("me")).id });
    await second(path + "schedule", { date, slot });
    await second(path + "collect", { [b.id]: kg });
    await second(path + "confirm", {});
    return { ...ticket, path, kg };
  };
  const finish = async (ticket: any) => {
    await second(ticket.path + "process", {
      item: b.id,
      recycled: ticket.kg,
      residual: 0,
    });
    await second(ticket.path + "complete", {});
    const row = await Pickup.findById(ticket.id);
    assert.equal(row!.status, "COMPLETED");
    assert.equal(
      row!.transactions.filter((t) => t.status === "PAID").length,
      1,
    );
  };
  const free = await ready(0.01, 0.1);
  await customer(free.path + "pay", {});
  assert.equal(session.amount_total, 0);
  Object.assign(session, {
    status: "complete",
    payment_status: "no_payment_required",
    payment_intent: null,
  });
  await webhook(200);
  await webhook(200);
  await finish(free);
  const left = await ready(2, 20),
    right = await ready(3, 15);
  const pay = left.path + "pay",
    group = { additional: [right.id] };
  await customer(pay, { additional: [left.id] }, 400);
  const foreign = await ready(1, 10, other);
  await customer(pay, { additional: [foreign.id] }, 409);
  assert.equal((await Pickup.findById(foreign.id))!.checkoutGroup, undefined);
  checkoutError = "amount_too_small";
  await customer(pay, { additional: [tiny.id] }, 422);
  for (const key of [left.id, tiny.id]) {
    const pending = await Pickup.findById(key);
    assert.equal(pending!.checkoutGroup, undefined);
    assert.equal(pending!.payment, "UNPAID");
  }
  checkoutError = "";
  await customer(pay, { additional: [free.id] }, 409);
  await customer(pay, group);
  assert.equal(session.amount_total, 8500);
  assert.equal((await customer(right.path + "pay", {})).url, session.url);
  await customer(pay, { result: "cancelled", cancelRef });
  for (const item of [left, right])
    assert.equal((await Pickup.findById(item.id))!.payment, "FAILED");
  await customer(pay, group);
  Object.assign(session, {
    payment_intent: "pi_combined",
    status: "complete",
    payment_status: "paid",
    amount_total: 4000,
  });
  await webhook(400);
  session.amount_total = 8500;
  await webhook(200);
  await webhook(200);
  await finish(left);
  await finish(right);
  assert.equal((await customer("dashboard")).stats["Total paid"], 265);
  console.log(
    "Verified no-charge and combined 40 + 45, cancellation, retry, replay, recycling and completion",
  );
  console.log(
    "Exact 0.04, legacy weight pricing, verified test webhook and single ledger entry passed",
  );
});
