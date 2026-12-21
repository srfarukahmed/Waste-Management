import { useState } from "react";
import { api, Data, Entry, label, money, Person, Ticket } from "../lib";
import { Field, Form, Upload } from "./Common";
const choices = (list: Entry[]): [string, string][] =>
  list
    .filter((x) => x.active)
    .map((x) => [x.id, x.name + (x.city ? ", " + x.city : "")]);
const slotOptions: [string, string][] = [
  "08:00–11:00",
  "11:00–14:00",
  "14:00–17:00",
].map((x) => [x, x]);
export function Booking({ data }: { data: Data }) {
  const [selected, set] = useState<string[]>([]),
    [review, show] = useState<Record<string, string>>();
  const items = data.categories.filter((x) => selected.includes(x.id));
  if (!data.categories.length || !data.areas.length)
    return (
      <section className="panel">
        Booking is unavailable until an active service area and material are
        listed. Please check back later.
      </section>
    );
  return (
    <Form
      submit={review ? "Submit request" : "Review request"}
      action={async (v) => {
        if (!items.length) throw Error("Select at least one material");
        if (!review) {
          show(v);
          return;
        }
        const r = await api("/requests", {
          address: v.address,
          area: v.area,
          date: v.date,
          slot: v.slot,
          instructions: v.instructions,
          items: items.map((x) => ({
            id: x.id,
            estimated: v[x.id],
            price: x.price,
            note: v["n" + x.id],
            photo: v["p" + x.id],
          })),
        });
        location.assign("/dashboard/requests/" + r.id + "?created=1");
      }}
    >
      <div className="flowColumn" hidden={!!review}>
        <h3>1. Select waste categories</h3>
        {data.categories.map((x) => (
          <label className="row" key={x.id}>
            <input
              type="checkbox"
              checked={selected.includes(x.id)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...selected, x.id]
                    : selected.filter((i) => i !== x.id),
                )
              }
            />
            {x.name} · {money(x.price)}/kg
          </label>
        ))}
        <h3>2. Estimate quantity</h3>
        {items.map((x) => (
          <fieldset key={x.id}>
            <Field name={x.id} title={x.name + " (kg)"} type="number" />
            <Field name={"n" + x.id} title="Description" optional />
            <Upload name={"p" + x.id} title="Waste photo" />
          </fieldset>
        ))}
        <h3>3. Pickup information</h3>
        <Field name="address" />
        <Field name="area" options={choices(data.areas)} />
        <Field name="date" type="date" />
        <Field name="slot" options={slotOptions} />
        <Field name="instructions" optional />
      </div>
      {review && (
        <>
          <h3>4. Review your request</h3>
          {items.map((x) => (
            <p key={x.id}>
              {x.name} · {review[x.id]} kg × {money(x.price)}
            </p>
          ))}
          <b>
            Estimate{" "}
            {money(
              Math.round(
                items.reduce(
                  (n, x) =>
                    n +
                    Math.round(Number(review[x.id]) * 100) *
                      Math.round(x.price * 100),
                  0,
                ) / 100,
              ) / 100,
            )}
          </b>
          <p>
            {review.address},{" "}
            {choices(data.areas).find((x) => x[0] === review.area)?.[1]} ·{" "}
            {review.date} {review.slot} · {review.instructions}
          </p>
          <button
            type="button"
            className="outline"
            onClick={() => show(undefined)}
          >
            Edit
          </button>
        </>
      )}
    </Form>
  );
}
export function Detail({
  r,
  data,
  user,
}: {
  r: Ticket;
  data: Data;
  user: Person;
}) {
  const admin = user.role === "admin",
    op = user.role === "operator",
    s = r.status,
    early = ["REQUESTED", "APPROVED", "SCHEDULED"].includes(s);
  const send = (action: string) => async (v: Record<string, string>) => {
    if (
      [
        "reject",
        "cancel",
        "complete",
        "collect",
        "confirm",
        "process",
        "assign",
      ].includes(action) &&
      !confirm("Confirm " + action + " for " + r.number + "?")
    )
      return;
    const result = await api("/requests/" + r.id + "/" + action, v);
    if (result.url) location.assign(result.url);
    else location.replace(location.pathname);
  };
  const q = new URLSearchParams(location.search);
  return (
    <div className="flowColumn">
      {q.has("created") && <b>Pickup requested successfully.</b>}
      {q.has("result") && (
        <b>
          {r.payment === "PAID"
            ? "Payment verified"
            : q.get("result") === "cancelled" && r.payment === "FAILED"
              ? "Checkout cancelled. You can retry."
              : "Payment status · " + r.payment}
        </b>
      )}
      <section className="panel flowColumn">
        <h2>{r.number}</h2>
        <b>
          {label(s)} · Payment {r.payment}
        </b>
        {r.reason}
        <p>
          Customer · {r.customer.name} · {r.customer.phone} · {r.customer.email}
        </p>
        <p>
          {r.address}, {r.area.name}, {r.area.city} · {r.instructions}
        </p>
        <p>
          Preferred · {r.date} {r.slot}
          <br />
          Scheduled · {r.scheduled || "Pending"} {r.time}
          <br />
          Operator · {r.operator?.name || "Unassigned"} {r.operator?.phone}
        </p>
        {r.items.map((i) => (
          <article key={i.id}>
            <h3>
              {i.name} · {money(i.price)}/kg
            </h3>
            Estimated {i.estimated} kg · Actual {i.actual ?? "—"} kg · {i.note}{" "}
            {i.photo && <a href={i.photo}>View image</a>}
            <p>
              Sorting · {i.processing}{" "}
              {i.recycled != null && (
                <>
                  · Recyclable {i.recycled} kg · Residual {i.residual} kg ·{" "}
                  {i.center} {i.remarks}
                </>
              )}
            </p>
          </article>
        ))}
        <b>
          Estimate {money(r.estimated)} · Final fee {money(r.final)}
        </b>
        <p>
          {r.collectedAt && new Date(r.collectedAt).toLocaleString()} {r.notes}{" "}
          {r.proof && <a href={r.proof}>View collection proof</a>}
        </p>
        <h3>Progress</h3>
        {r.history.map((h, i) => (
          <div key={i}>
            ● {label(h.status)} · {new Date(h.at).toLocaleString()}
          </div>
        ))}
      </section>
      {admin && early && (
        <>
          <Form
            submit={
              s === "REQUESTED" ? "Approve and assign" : "Reassign operator"
            }
            action={send("assign")}
          >
            <Field
              name="operator"
              options={choices(data.operators).filter(
                (x) => x[0] !== r.operator?.id,
              )}
            />
          </Form>
          <Form submit="Reject" action={send("reject")}>
            <Field name="reason" />
          </Form>
        </>
      )}
      {!op && early && (
        <Form submit="Cancel request" action={send("cancel")}>
          {null}
        </Form>
      )}
      {op && s === "APPROVED" && (
        <Form submit="Schedule pickup" action={send("schedule")}>
          <Field name="date" type="date" />
          <Field name="slot" options={slotOptions} />
        </Form>
      )}
      {op && s === "SCHEDULED" && (
        <Form submit="Record collection" action={send("collect")}>
          {r.items.map((i) => (
            <Field
              key={i.id}
              name={i.id}
              title={i.name + " actual kg"}
              type="number"
            />
          ))}
          <Upload name="proof" title="Collection proof" />
          <Field name="notes" optional />
        </Form>
      )}
      {op && s === "COLLECTED" && (
        <Form submit={"Confirm fee " + money(r.final)} action={send("confirm")}>
          {null}
        </Form>
      )}
      {user.role === "customer" && s === "AWAITING_PAYMENT" && (
        <Form submit="Pay Now" action={send("pay")}>
          Secure checkout with Stripe · {money(r.final)}
        </Form>
      )}
      {op &&
        s === "PAID" &&
        r.items.map(
          (i) =>
            i.processing === "PENDING" && (
              <Form
                key={i.id}
                submit="Save sorting"
                action={async (v) => {
                  if (
                    Math.round(+v.recycled * 100) +
                      Math.round(+v.residual * 100) !==
                    Math.round(i.actual! * 100)
                  )
                    throw Error("Weights must equal collected weight");
                  await send("process")({ ...v, item: i.id });
                }}
              >
                <h3>
                  {i.name} · {i.actual} kg
                </h3>
                <Field
                  name="recycled"
                  title="Recyclable kg"
                  min={0}
                  type="number"
                />
                <Field
                  name="residual"
                  title="Non-recyclable kg"
                  type="number"
                  min={0}
                />
                <Field name="center" options={choices(data.centers)} optional />
                <Field name="remarks" title="Processing notes" optional />
              </Form>
            ),
        )}
      {op &&
        s === "PAID" &&
        r.items.every((i) => i.processing === "PROCESSED") && (
          <Form submit="Mark completed" action={send("complete")}>
            {null}
          </Form>
        )}
    </div>
  );
}
