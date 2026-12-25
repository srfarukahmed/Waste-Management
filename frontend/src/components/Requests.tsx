import { stripeLimit } from "../lib";
import { notifyUpdate } from "../sync";
import { AreaMap } from "./AreaMap";
import { useState } from "react";
import {
  api,
  Data,
  Entry,
  label,
  money,
  weightCharge,
  Person,
  Ticket,
} from "../lib";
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
  const subtotal = review
    ? weightCharge(
        items.map((x) => ({ kg: Number(review[x.id]), price: x.price })),
      )
    : 0;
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
        if (items.length > 50)
          throw Error("Select up to 50 materials per request.");
        if (!review) {
          if (
            weightCharge(
              items.map((x) => ({ kg: Number(v[x.id]), price: x.price })),
            ) > (data.maxFee ?? 999999.99)
          )
            throw Error(
              "Split this pickup into smaller requests. The maximum fee is ৳999,999.99",
            );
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
        <small>
          Maximum {money(data.maxFee ?? 999999.99)} per pickup · {stripeLimit}
        </small>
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
          <AreaMap
            areas={data.areas}
            selected={data.areas.find((a) => a.id === review.area)}
          />
          {items.map((x) => (
            <p key={x.id}>
              {x.name} · {review[x.id]} kg × {money(x.price)}/kg{" "}
              {review["n" + x.id]}
            </p>
          ))}
          <small>
            Final fee uses measured weights and saved rates. {stripeLimit}
          </small>
          <b>Estimate {money(subtotal)}</b>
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
    else notifyUpdate("Request updated");
  };
  const actualSubtotal = weightCharge(
    r.items.map((i) => ({ price: i.price, kg: i.actual ?? 0 })),
  );
  const [selected, pick] = useState<string[]>([]);
  const locked = !!r.checkoutGroup || !!r.checkout;
  const options = data.requests.filter(
    (x) =>
      x.id !== r.id &&
      (locked
        ? r.checkoutGroup?.includes(x.id)
        : x.status === "AWAITING_PAYMENT" &&
          x.payment !== "PAID" &&
          !x.checkout &&
          !x.checkoutGroup &&
          (x.final ?? 0) > 0 &&
          (x.minimumFee == null ||
            x.minimumAcceptedAt ||
            weightCharge(
              x.items.map((i) => ({ kg: i.actual ?? 0, price: i.price })),
            ) >= x.minimumFee)),
  );
  const extra = options.filter((x) => locked || selected.includes(x.id));
  const combined =
    (Math.round((r.final ?? 0) * 100) +
      extra.reduce((sum, x) => sum + Math.round(x.final! * 100), 0)) /
    100;
  const q = new URLSearchParams(location.search);
  return (
    <div className="flowColumn">
      {q.has("created") && s === "REQUESTED" && (
        <b>Pickup requested successfully.</b>
      )}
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
        {r.items.some((i) => i.processing === "PROCESSED") && (
          <section aria-label="Recycling summary">
            <h3>Recycling summary</h3>
            <p>
              {r.items.filter((i) => i.processing === "PROCESSED").length} of{" "}
              {r.items.length} materials sorted ·{" "}
              {r.items.reduce((n, i) => n + (i.recycled ?? 0), 0).toFixed(2)} kg
              recyclable ·{" "}
              {r.items.reduce((n, i) => n + (i.residual ?? 0), 0).toFixed(2)} kg
              non-recyclable
            </p>
          </section>
        )}
        {r.minimumFee != null && (
          <small>
            Minimum per pickup {money(r.minimumFee)}
            {r.final != null && actualSubtotal < r.minimumFee && (
              <> · By weight {money(actualSubtotal)} · Minimum applied</>
            )}
          </small>
        )}
        <b>
          Estimate {money(r.estimated)} · Final fee {money(r.final)}
        </b>
        <p>
          {r.collectedAt && new Date(r.collectedAt).toLocaleString()} {r.notes}{" "}
          {r.proof && <a href={r.proof}>View collection proof</a>}
        </p>
        <AreaMap areas={data.areas} selected={r.area} />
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
          <small>
            Maximum {money(data.maxFee ?? 999999.99)} per pickup{" "}
            {r.minimumFee != null && <> · Minimum {money(r.minimumFee)}</>}
          </small>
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
      {user.role === "customer" &&
        s === "AWAITING_PAYMENT" &&
        (data.stripeEnabled ? (
          <Form
            submit={
              r.final === 0
                ? "Confirm no-charge checkout"
                : r.payment === "FAILED"
                  ? "Retry payment"
                  : r.payment === "PENDING"
                    ? "Resume checkout"
                    : "Pay Now"
            }
            action={async (values) => {
              const result = await api("/requests/" + r.id + "/pay", {
                ...values,
                additional: locked ? [] : extra.map((x) => x.id),
              });
              location.assign(result.url);
            }}
          >
            {r.final === 0 ? (
              <p>
                The measured fee rounds to ৳0.00. Confirm on Stripe to finish
                without a card charge.
              </p>
            ) : (
              <>
                <small>{stripeLimit}</small>
                {options.length > 0 && (
                  <fieldset className="flowColumn">
                    <legend>
                      {locked
                        ? "Included in this checkout"
                        : "Combine unpaid pickups (optional)"}
                    </legend>
                    {options.map((x) => (
                      <label key={x.id} className="minimumConsent">
                        <input
                          type="checkbox"
                          checked={locked || selected.includes(x.id)}
                          disabled={
                            locked ||
                            (extra.length >= 49 && !selected.includes(x.id))
                          }
                          onChange={(e) =>
                            pick(
                              e.target.checked
                                ? [...selected, x.id]
                                : selected.filter((key) => key !== x.id),
                            )
                          }
                        />
                        <span>
                          {x.number} · {money(x.final)}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}
              </>
            )}
            {r.minimumFee != null && actualSubtotal < r.minimumFee && (
              <label className="minimumConsent">
                <input
                  type="checkbox"
                  name="minimumConsent"
                  value={String(r.minimumFee)}
                  required
                />
                <span>
                  My weight-based fee is {money(actualSubtotal)}. I agree to pay
                  the minimum pickup charge of{" "}
                  <strong>{money(r.minimumFee)}</strong>.
                </span>
              </label>
            )}
            <b className="checkoutTotal" aria-live="polite">
              Checkout total · {money(combined)}
            </b>
            {r.final !== 0 && (
              <small>Stripe test checkout · Use test cards only</small>
            )}
          </Form>
        ) : (
          <section className="panel">
            <h3>Balance due · {money(r.final)}</h3>
            <p>
              Card checkout is temporarily unavailable. Your pickup is saved and
              no charge has been made.
            </p>
          </section>
        ))}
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
export function List({
  rows,
  root,
  payments = false,
}: {
  rows: Ticket[];
  root: string;
  payments?: boolean;
}) {
  const [q, search] = useState(""),
    [s, status] = useState(""),
    [p, pay] = useState(""),
    [asc, sort] = useState(false),
    [page, go] = useState(0);
  const needle = q.trim().toLowerCase();
  const items = rows.filter(
    (x) => (!s || x.status === s) && (payments || !p || x.payment === p),
  );
  const list = items
    .flatMap((x) =>
      (payments
        ? x.transactions.filter((t) => !p || t.status === p)
        : [undefined]
      ).map((t) => ({ x, t })),
    )
    .filter(({ x, t }) =>
      [
        x.number,
        t?.id,
        x.customer.name,
        x.operator?.name,
        x.address,
        x.area.name,
        x.area.city,
        ...x.items.map((i) => i.name),
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    )
    .sort(
      (a, b) =>
        (asc ? 1 : -1) *
        (a.t?.at ?? a.x.createdAt).localeCompare(b.t?.at ?? b.x.createdAt),
    )
    .map(({ x, t }) => (
      <tr key={x.id + t?.id}>
        <td>
          <a href={root + "/requests/" + x.id}>
            {x.number}
            <br />
            {t ? "View request →" : "View details →"}
          </a>
        </td>
        <td>
          {t ? (
            <details open>
              <summary>View details · {t.gatewayId ?? t.id}</summary>
              {t.method} · {new Date(t.at).toLocaleString()} · {money(t.amount)}{" "}
              · {t.status}
            </details>
          ) : (
            <>
              {x.customer.name}
              <br />
              {x.address}, {x.area.name} · {x.date}
              <br />
              {x.items
                .map((i) => i.name + " " + i.estimated + " kg")
                .join(", ")}
            </>
          )}
        </td>
        <td>
          <span className="badge">{label(x.status)}</span>{" "}
          <span className="paymentBadge" data-state={t?.status || x.payment}>
            {t?.status || x.payment}
          </span>
        </td>
      </tr>
    ));
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(list.length / 6) - 1),
  );
  return (
    <section className="panel">
      <div className="row" onChange={() => go(0)}>
        <input
          aria-label={payments ? "Search transactions" : "Search requests"}
          placeholder={
            payments ? "Request or transaction ID" : "Search requests"
          }
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {["status", "payment"].map((k, i) => (
          <select
            key={k}
            aria-label={k}
            onChange={(e) => (i ? pay : status)(e.target.value)}
          >
            <option value="">All {k}</option>
            {Array.from(
              new Set(
                i && payments
                  ? rows.flatMap((x) => x.transactions.map((t) => t.status))
                  : rows.map((x) => (i ? x.payment : x.status)),
              ),
            ).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
        <button
          title={payments ? "Sort by transaction date" : "Sort by request date"}
          onClick={() => {
            go(0);
            sort(!asc);
          }}
        >
          {asc ? "Oldest" : "Newest"}
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Request</th>
            <th>{payments ? "Transaction" : "Pickup"}</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>{list.slice(currentPage * 6, currentPage * 6 + 6)}</tbody>
      </table>
      {!list.length && <p>No records found.</p>}
      <div className="row">
        <button disabled={!currentPage} onClick={() => go(currentPage - 1)}>
          Previous
        </button>
        {currentPage + 1}
        <button
          disabled={list.length <= (page + 1) * 6}
          onClick={() => go(currentPage + 1)}
        >
          Next
        </button>
      </div>
    </section>
  );
}
