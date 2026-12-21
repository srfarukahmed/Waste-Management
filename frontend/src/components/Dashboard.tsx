import { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { api, base, Data, Entry, home, money, Person } from "../lib";
import { Brand, Field, Form, Upload } from "./Common";
import { Profile } from "./Public";
import { Booking, Detail, List } from "./Requests";
function Manage({
  kind,
  data,
}: {
  kind: "areas" | "categories" | "operators" | "centers";
  data: Data;
}) {
  const [edit, set] = useState<Entry>(),
    [query, search] = useState(""),
    [filter, change] = useState(""),
    [reverse, sort] = useState(false),
    [page, go] = useState(0);
  const ops = kind === "operators",
    cat = kind === "categories";
  const rows = data[kind]
    .filter(
      (x) =>
        (!filter || String(x.active) === filter) &&
        [x.name, x.email, x.city, x.description, x.phone]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name) * (reverse ? -1 : 1));
  return (
    <>
      <Form
        key={edit?.id || "new"}
        submit={edit ? "Save changes" : "Create"}
        action={async (v) => {
          if (
            edit?.active &&
            v.active === "false" &&
            !confirm("Deactivate " + edit.name + "?")
          )
            return;
          await api("/manage/" + kind, { ...v, id: edit?.id });
          location.reload();
        }}
      >
        <h3>
          {edit ? "Edit" : "New"}{" "}
          {kind === "categories" ? "category" : kind.slice(0, -1)}
        </h3>
        <Field name="name" value={edit?.name} />
        {ops ? (
          <>
            {edit ? (
              <p>{edit.email}</p>
            ) : (
              <>
                <Field name="email" type="email" />
                <Field
                  name="password"
                  title="Temporary password"
                  type="password"
                />
              </>
            )}
            <Field name="phone" type="tel" value={edit?.phone} />
          </>
        ) : (
          <>
            <Field name="description" value={edit?.description} />
            {cat ? (
              <>
                <Field name="examples" value={edit?.examples} />
                <Field
                  name="price"
                  type="number"
                  title="USD per kg"
                  value={edit?.price}
                />
                <Upload
                  name="image"
                  title="Category image"
                  required
                  value={edit?.image}
                />
              </>
            ) : (
              <Field name="city" value={edit?.city} />
            )}
          </>
        )}
        <Field
          name="active"
          options={[
            ["true", "Active"],
            ["false", "Inactive"],
          ]}
          value={String(edit?.active ?? true)}
        />
        {edit && (
          <button type="button" onClick={() => set(undefined)}>
            Discard edit
          </button>
        )}
      </Form>
      <div className="row" onChange={() => go(0)}>
        <input placeholder="Search" onChange={(e) => search(e.target.value)} />
        <select aria-label="Filter" onChange={(e) => change(e.target.value)}>
          <option value="">All</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <button onClick={() => sort(!reverse)}>
          Name {reverse ? "↓" : "↑"}
        </button>
      </div>
      {rows.slice(page * 6, page * 6 + 6).map((x) => {
        const assigned = data.requests.filter((r) => r.operator?.id === x.id);
        return (
          <article className="panel flowColumn" key={x.id}>
            <h3>
              {x.name} · {x.active ? "Active" : "Inactive"}
            </h3>
            {x.image && <img src={x.image} width="120" alt={x.name} />}
            {x.description} {x.city} {x.examples}{" "}
            {cat && money(x.price) + "/kg"} {x.email} {x.phone}
            {ops && (
              <details>
                <summary>
                  {assigned.length} assigned ·{" "}
                  {assigned.filter((r) => r.status === "COMPLETED").length}{" "}
                  completed ·{" "}
                  {assigned
                    .flatMap((r) => r.items)
                    .reduce((n, i) => n + (i.actual || 0), 0)
                    .toFixed(2)}{" "}
                  kg
                </summary>
                {assigned.map((r) => (
                  <p key={r.id}>
                    <a href={"/admin/requests/" + r.id}>
                      {r.number} {r.status}
                    </a>
                  </p>
                ))}
              </details>
            )}
            <div className="row">
              <button
                onClick={() => {
                  set(x);
                  scrollTo(0, 0);
                }}
              >
                Edit
              </button>
              <button
                className="outline"
                onClick={async () => {
                  if (
                    confirm(
                      "Delete " +
                        x.name +
                        "? Used records will be deactivated.",
                    )
                  )
                    try {
                      await api("/manage/" + kind + "/remove", { id: x.id });
                      location.reload();
                    } catch (e) {
                      alert(e);
                    }
                }}
              >
                Delete
              </button>
            </div>
          </article>
        );
      })}
      <div className="row">
        <button disabled={!page} onClick={() => go(page - 1)}>
          Previous
        </button>
        {page + 1}
        <button
          disabled={rows.length <= page * 6 + 6}
          onClick={() => go(page + 1)}
        >
          Next
        </button>
      </div>
    </>
  );
}
