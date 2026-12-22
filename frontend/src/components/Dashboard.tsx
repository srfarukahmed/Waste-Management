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
                  title="BDT per kg"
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
export function Dashboard({
  data,
  user,
  path,
}: {
  data: Data;
  user: Person;
  path: string;
}) {
  const role = user.role,
    root = base(role),
    dash = home(role),
    prefix = role === "customer" ? dash : root;
  const tabs = [
    dash,
    prefix + "/requests",
    ...(role === "customer"
      ? ["/dashboard/request-pickup", "/dashboard/payments"]
      : role === "operator"
        ? ["/operator/recycling"]
        : [
            "/admin/categories",
            "/admin/operators",
            "/admin/areas",
            "/admin/centers",
          ]),
    dash + "/profile",
    dash + "/notifications",
  ];
  const current = path.split("/").pop()!,
    ticket =
      path.startsWith(prefix + "/requests/") &&
      data.requests.find((x) => x.id === current);
  return (
    <div className="shell">
      <aside>
        <Brand />
        {tabs.map((t) => (
          <a key={t} className={t === path ? "selected" : ""} href={t}>
            {t.split("/").pop()?.replace("-", " ")}
          </a>
        ))}
        <a href="/">Public site ↗</a>
      </aside>
      <main className="flowColumn">
        <div className="row spread">
          <small>{role} workspace</small>
          <a href={dash + "/notifications"}>
            Notifications ({data.alerts.length})
          </a>
          <Profile user={user} />
        </div>
        <h2>
          {ticket
            ? "Request details"
            : tabs.includes(path)
              ? current.replace("-", " ")
              : "404 · Record unavailable"}
        </h2>
        {ticket ? (
          <Detail r={ticket} data={data} user={user} />
        ) : !tabs.includes(path) ? (
          <a href={dash}>Return to dashboard</a>
        ) : path === dash ? (
          <>
            {location.search.includes("welcome") && (
              <b>Signed in successfully.</b>
            )}
            <div className="cards">
              {Object.entries(data.stats).map(([k, v]) => (
                <article className="panel" key={k}>
                  {k}
                  <h3>{/paid|revenue/i.test(k) ? money(v) : +v.toFixed(2)}</h3>
                </article>
              ))}
            </div>
            <div className="cards charts">
              {Object.entries(data.charts).map(([k, v]) => (
                <article key={k} className="panel">
                  <h3>{k}</h3>
                  {v.length ? (
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={v}>
                        <XAxis dataKey="name" fontSize={11} />
                        <YAxis width={42} />
                        <Tooltip />
                        <Bar
                          dataKey="value"
                          fill="#168561"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <p>No activity yet.</p>
                  )}
                </article>
              ))}
            </div>
            <h3>Recent requests</h3>
            <List rows={data.requests.slice(0, 5)} root={prefix} />
          </>
        ) : current === "profile" ? (
          <>
            <Form
              submit="Update profile"
              action={async (v) => {
                await api("/profile", v);
                location.reload();
              }}
            >
              {user.email}
              <Field name="name" value={user.name} />
              <Field name="phone" type="tel" value={user.phone} />
              <Upload name="image" title="Profile photo" value={user.image} />
            </Form>
            {data.googleEnabled && (
              <Form
                submit="Connect Google"
                action={async () => {
                  const profile = location.origin + dash + "/profile";
                  const { url } = await api("/auth/link-social", {
                    provider: "google",
                    callbackURL: profile + "?google=connected",
                    errorCallbackURL: profile + "?google=failed",
                    disableRedirect: true,
                  }, false);
                  if (!url) throw Error("Google authorization is unavailable.");
                  location.assign(url);
                }}
              >
                <h3>Google sign-in</h3>
                <p>Choose the Google account matching {user.email}.</p>
                {location.search.includes("google=connected") && <b>Google connected. You can now sign in with Google.</b>}
                {location.search.includes("google=failed") && <p role="alert">Unable to connect Google. Check the email and try again.</p>}
              </Form>
            )}
            <Form
              submit="Change password"
              action={async (v) => {
                if (v.newPassword !== v.confirmPassword)
                  throw Error("New passwords do not match");
                await api(
                  "/auth/change-password",
                  {
                    currentPassword: v.currentPassword,
                    newPassword: v.newPassword,
                    revokeOtherSessions: true,
                  },
                  false,
                );
                location.assign(dash + "/profile?password=updated");
              }}
            >
              <h3>Account security</h3>
              {location.search.includes("password=updated") && (
                <b>Password updated.</b>
              )}
              <Field
                name="currentPassword"
                type="password"
                title="Current password"
              />
              <Field name="newPassword" type="password" title="New password" />
              <Field
                name="confirmPassword"
                type="password"
                title="Confirm new password"
              />
            </Form>
          </>
        ) : current === "notifications" ? (
          data.alerts.length ? (
            data.alerts.map((a) => (
              <a
                key={a.eventId}
                className="panel"
                href={prefix + "/requests/" + a.id}
              >
                {a.text} · {new Date(a.at).toLocaleString()}
              </a>
            ))
          ) : (
            "No notifications yet."
          )
        ) : current === "request-pickup" ? (
          <Booking data={data} />
        ) : ["requests", "payments", "recycling"].includes(current) ? (
          <List
            root={prefix}
            rows={
              current === "recycling"
                ? data.requests.filter((x) =>
                    ["PAID", "COMPLETED"].includes(x.status),
                  )
                : data.requests
            }
            payments={current === "payments"}
          />
        ) : (
          <Manage data={data} kind={current as "areas"} />
        )}
      </main>
    </div>
  );
}
