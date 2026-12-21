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
