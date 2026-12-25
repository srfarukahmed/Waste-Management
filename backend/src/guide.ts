import { records } from "./db.js";
type Message = { role: string; text: string };

// Payment questions are handled locally, before area and material matching.
export function isPaymentQuestion(text: string) {
  return /\b(?:payments?|pay|paid|paying|bills?|billing|receipts?|transactions?|invoices?|refunds?|stripe|checkout|balance due|amount due|outstanding balance|baki)\b|পেমেন্ট|বিল(?:টি|টা|ের)?(?:\s|$|[?!।])|রসিদ|লেনদেন|পরিশোধ|বকেয়া|টাকা (?:দিয়েছি|দিয়েছিলাম|কেটেছে)/i.test(
    text.normalize("NFC"),
  );
}

function paymentHelp(q: string, bn: boolean) {
  const history = bn
    ? "আমি ব্যক্তিগত পেমেন্টের তথ্য দেখতে পারি না। আপনার Customer অ্যাকাউন্টে লগইন করে Dashboard → Payments খুলুন। টাকার পরিমাণ, তারিখ ও স্ট্যাটাস জানতে View details দেখুন।"
    : "I can’t see your private payment records. Sign in as a customer and open Dashboard → Payments. Choose View details for the amount, date and status.";
  if (
    /\b(?:failed|declined|retry|cancelled|canceled)\b|ব্যর্থ|বাতিল|আবার চেষ্টা/i.test(
      q,
    )
  )
    return (
      history +
      (bn
        ? " পেমেন্ট ব্যর্থ হলে Dashboard → Requests থেকে পিকআপটি খুলে Retry payment বেছে নিন।"
        : " If it failed, open the pickup in Dashboard → Requests and choose Retry payment.")
    );
  if (
    /\b(?:minimum|combine|combined|small|limit)\b|ন্যূনতম|একসাথে|একসঙ্গে|ছোট বিল/i.test(
      q,
    )
  )
    return bn
      ? "পিকআপে ন্যূনতম ফি নেই। Stripe ছোট বিল না নিলে Dashboard → Requests থেকে পিকআপটি খুলে অন্য যোগ্য বকেয়া বিল যোগ করুন অথবা পরের বিলের জন্য অপেক্ষা করুন। বাড়তি ফি নেই।"
      : "No minimum pickup fee. If Stripe declines a small bill, open the pickup in Dashboard → Requests and combine eligible unpaid bills or wait for another bill. There is no surcharge.";
  if (
    /\b(?:how|where|when) (?:do i |can i |should i |to )?(?:pay|checkout)\b|\bpayment methods?\b|(?:পেমেন্ট|পরিশোধ).*(?:করব|করতে)|payment korbo/i.test(
      q,
    )
  )
    return bn
      ? "চূড়ান্ত ফি নির্ধারণ হলে Dashboard → Requests থেকে পিকআপটি খুলুন। Pay Now বেছে নিয়ে Stripe টেস্ট চেকআউট শেষ করুন। রসিদ পাবেন Dashboard → Payments-এ।"
      : "Once the fee is confirmed, open the pickup in Dashboard → Requests. Choose Pay Now and complete Stripe test checkout. Find your receipt in Dashboard → Payments.";
  return history;
}

const tips = [
  [
    /plastic|bottle|\bpet\b|প্লাস্টিক|বোতল/i,
    "Empty, rinse and dry bottles. Keep food film separate. Sorted plastic is washed, shredded and melted into pellets.",
    "বোতল খালি করে ধুয়ে শুকিয়ে রাখুন। খাবারের মোড়ক আলাদা রাখুন। বাছাই করা প্লাস্টিক কুচি করে গলিয়ে দানা তৈরি হয়।",
  ],
  [
    /paper|cardboard|carton|books?\b|কাগজ|কার্টন|বই/i,
    "Flatten boxes and keep paper dry. Remove tape and oily sections. Clean fibre is pulped, screened and rolled into sheets.",
    "কার্টন ভাঁজ করে টেপ ও তেল লাগা অংশ সরিয়ে ফেলুন। শুকনো কাগজ থেকে মণ্ড তৈরি করে নতুন কাগজ বানানো হয়।",
  ],
  [
    /glass|jar|কাচ|গ্লাস/i,
    "Rinse intact jars and remove lids. Keep broken glass separate. Sorted glass is crushed and melted for new containers.",
    "অক্ষত জার ধুয়ে ঢাকনা খুলুন। ভাঙা কাচ আলাদা রাখুন। বাছাই করা কাচ গলিয়ে নতুন পাত্র তৈরি হয়।",
  ],
  [
    /metal|alumin|steel|tin can|cans|ধাতু|টিন|লোহা/i,
    "Rinse empty cans and separate sharp items. Sorted metal is melted and cast into new products.",
    "ক্যান ধুয়ে ধারালো জিনিস আলাদা রাখুন। ধাতু বাছাইয়ের পর গলিয়ে নতুন পণ্য তৈরি করা হয়।",
  ],
  [
    /organic|food|peel|compost|জৈব|খাবার|খোসা/i,
    "Drain vegetable scraps and keep packaging out of the container. Clean plant scraps can be composted.",
    "সবজির খোসা থেকে পানি ঝরিয়ে নিন। প্যাকেট আলাদা রাখুন। উদ্ভিজ্জ বর্জ্য দিয়ে কম্পোস্ট হয়।",
  ],
  [
    /electronic|e.waste|charger|cable|phone|ইলেকট্রনিক|চার্জার|তার/i,
    "Keep cables and small devices dry. Remove personal data before handover. Separate damaged batteries and consult a specialist.",
    "তার ও ছোট যন্ত্র শুকনো রাখুন। হস্তান্তরের আগে ব্যক্তিগত তথ্য মুছে ফেলুন। নষ্ট ব্যাটারি বিশেষজ্ঞের কাছে দিন।",
  ],
] as const;
export async function guide(messages: Message[]) {
  const q = messages.at(-1)!.text,
    bn = /[\u0980-\u09FF]/.test(q);
  if (isPaymentQuestion(q)) return paymentHelp(q, bn);
  const say = (en: string, bd: string) => (bn ? bd : en);
  const areas = await records
    .find({ active: true, kind: "areas" })
    .sort({ name: 1 })
    .toArray();
  const cats = await records
    .find({ active: true, kind: "categories" })
    .sort({ name: 1 })
    .toArray();
  const pricing = say(
    "No minimum pickup fee. Stripe may decline small bills below the equivalent of US$0.50.",
    "পিকআপে ন্যূনতম ফি নেই। ০.৫০ মার্কিন ডলারের সমমূল্যের নিচে Stripe পেমেন্ট প্রত্যাখ্যান করতে পারে।",
  );
  if (/minimum|ন্যূনতম/i.test(q)) return pricing;
  const rates = cats.map((c) => c.name + " · ৳" + c.price + "/kg").join("\n");
  const booking = say(
    "Open Dashboard → Request pickup. Select materials, enter kg, address, area and a preferred slot, then review and submit. An operator confirms the schedule after approval. Your final fee uses the measured weight and the rate saved at booking.",
    "Dashboard → Request pickup খুলুন। বর্জ্য, ওজন, ঠিকানা, এলাকা ও সময় বেছে নিয়ে জমা দিন। অনুমোদনের পর অপারেটর সময় নিশ্চিত করবেন। আসল ওজন ও বুকিংয়ের দর অনুযায়ী ফি হবে।",
  );
  if (/my (order|request|status|payment)|আমার.*(অর্ডার|পেমেন্ট|স্ট্যাটাস)/i.test(q))
    return say(
      "I can't see private records. Open Dashboard → Requests or Payments to check your status.",
      "আমি ব্যক্তিগত রেকর্ড দেখতে পারি না। Dashboard → Requests বা Payments দেখুন।",
    );
  if (
    /area|location|where|coverage|এলাকা|কোথা|ঢাকা/i.test(q) ||
    areas.some((a) => q.toLowerCase().includes(a.name.toLowerCase()))
  )
    return (
      say("Active pickup areas in Dhaka", "ঢাকায় সংগ্রহের এলাকা") +
      "\n" +
      (areas.map((a) => a.name).join(" · ") || "—")
    );
  if (/book a|schedule|request|pickup|পিকআপ|বুকিং|সংগ্রহ/i.test(q))
    return booking + "\n" + pricing;
  if (/reduce|reuse|কমাব|কমানো/i.test(q))
    return say(
      "Carry a refillable bottle, choose reusable bags, repair before replacing, and separate dry recyclables from food.",
      "বারবার ব্যবহারযোগ্য বোতল ও ব্যাগ নিন। ফেলে দেওয়ার আগে মেরামত করুন। শুকনো বর্জ্য খাবার থেকে আলাদা রাখুন।",
    );
  const prices = /rate|cost|price|fee|charge|kg|দাম|খরচ|ফি|কেজি/i.test(q);
  const topic =
    tips.find(([re]) => re.test(q)) ||
    (prices
      ? tips.find(([re]) =>
          re.test(messages.filter((m) => m.role === "user").at(-2)?.text || ""),
        )
      : undefined);
  if (topic) {
    const c = cats.find((c) => topic[0].test(c.name));
    const normalized = q.replace(/[০-৯]/g, (d) =>
      String(d.charCodeAt(0) - 0x09e6),
    );
    const kg = Number(normalized.match(/(\d+(?:\.\d+)?)\s*(?:kg|কেজি)/i)?.[1]);
    return (
      (c
        ? c.name +
          " · ৳" +
          c.price +
          "/kg" +
          (kg > 0 && kg <= 100000
            ? "\n" +
              kg +
              " kg ≈ ৳" +
              (
                (Math.round(kg * 100) * Math.round(c.price * 100)) /
                10000
              ).toFixed(2)
            : "") +
          "\n" +
          c.examples +
          "\n" +
          pricing
        : say(
            "This material is not currently listed.",
            "এই উপকরণটি এখন তালিকায় নেই।",
          )) +
      "\n\n" +
      say(topic[1], topic[2])
    );
  }
  return (
    say(
      "Here are our accepted materials. Ask about a material, pickup areas or how to book.",
      "গ্রহণযোগ্য বর্জ্যের তালিকা। ধরন, এলাকা বা পিকআপ নিয়ে প্রশ্ন করুন।",
    ) +
    "\n\n" +
    pricing +
    "\n" +
    (rates ||
      say("No active materials yet.", "আপাতত কোনো উপকরণ তালিকাভুক্ত নেই।"))
  );
}
