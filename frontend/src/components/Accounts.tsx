import { useState } from "react";
import { Users, Truck, ShieldCheck } from "lucide-react";
import { api, Data, Person, Role } from "../lib";
import { notifyUpdate } from "../sync";
import { Form, Field } from "./Common";

const roles = [
  ["customer", "Customers", Users],
  ["operator", "Operators", Truck],
  ["admin", "Admins", ShieldCheck],
] as const;
type Editor = { role: Role; account?: Person; remove?: boolean };

export function Accounts({ data, user }: { data: Data; user: Person }) {
  const [role, select] = useState<Role>("customer");
  const [query, search] = useState("");
  const [status, filter] = useState("");
  const [page, go] = useState(0);
  const [reverse, sort] = useState(false);
  const [editor, open] = useState<Editor>();
  if (!data.directory)
    return (
      <p>Account directory is loading. Refresh if it stays unavailable.</p>
    );
  const people = data.directory;
  const matches = people
    .filter(
      (p) =>
        p.role === role &&
        (!status || String(p.active) === status) &&
        [p.name, p.email, p.phone]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name) * (reverse ? -1 : 1));
  const last = Math.max(0, Math.ceil(matches.length / 6) - 1),
    current = Math.min(page, last);
  const tickets = (p: Person) =>
    data.requests.filter((r) =>
      p.role === "customer" ? r.customer.id === p.id : r.operator?.id === p.id,
    );
  const busy = (p: Person) =>
    tickets(p).some(
      (r) => !["CANCELLED", "COMPLETED", "REJECTED"].includes(r.status),
    );
  const target = editor?.account;
  const keep = target && tickets(target).length > 0;
  function show(next: Editor) {
    open(next);
    window.scrollTo(0, 0);
  }
  return (
    <section className="directory flowColumn">
      <div className="roleCounts">
        {roles.map(([key, title, Icon]) => {
          const list = people.filter((p) => p.role === key);
          return (
            <button
              type="button"
              key={key}
              aria-pressed={role === key}
              onClick={() => {
                select(key);
                search("");
                filter("");
                go(0);
                open(undefined);
              }}
            >
              <Icon size={20} />
              <span>{title}</span>
              <strong>{list.length}</strong>
              <small>{list.filter((p) => p.active).length} active</small>
            </button>
          );
        })}
      </div>
      {editor && (
        <Form
          key={target?.id + String(editor.remove) + role}
          submit={
            editor.remove
              ? keep
                ? "Deactivate account"
                : "Delete account"
              : target
                ? "Save changes"
                : "Create account"
          }
          action={async (v) => {
            const action = editor.remove
              ? "remove"
              : target
                ? "update"
                : "create";
            if (
              target &&
              (editor.remove || (target.active && v.active === "false")) &&
              !confirm(
                (keep || !editor.remove
                  ? "Deactivate "
                  : "Permanently delete ") +
                  target.name +
                  "?",
              )
            )
              return;
            if (role === "operator")
              await api(
                "/manage/operators" + (editor.remove ? "/remove" : ""),
                { active: "true", ...v, id: target?.id },
              );
            else
              await api("/manage/accounts", {
                ...v,
                action,
                role,
                id: target?.id,
              });
            open(undefined);
            go(0);
            search("");
            filter("");
            notifyUpdate(
              "Account " +
                (editor.remove
                  ? keep
                    ? "deactivated"
                    : "deleted"
                  : target
                    ? "updated"
                    : "created"),
            );
          }}
        >
          <h3>
            {editor.remove
              ? keep
                ? "Deactivate"
                : "Delete"
              : target
                ? "Edit"
                : "New"}{" "}
            {role}
          </h3>
          {target && (
            <p>
              {target.name} · {target.email}
            </p>
          )}
          {editor.remove ? (
            <p>
              {keep
                ? "Pickup history will be kept. You can reactivate this account later."
                : "This permanently removes the account and its sign-in methods."}
            </p>
          ) : (
            <>
              <Field name="name" title="Full name" value={target?.name} />
              {!target && <Field name="email" type="email" />}
              <Field name="phone" type="tel" value={target?.phone} />
              {!target && (
                <Field
                  name="password"
                  type="password"
                  title="Temporary password"
                />
              )}
              {target && !busy(target) && (
                <Field
                  name="active"
                  title="Account status"
                  value={String(target.active)}
                  options={[
                    ["true", "Active"],
                    ["false", "Inactive"],
                  ]}
                />
              )}
              {target && busy(target) && (
                <input type="hidden" name="active" value="true" />
              )}
            </>
          )}
          {role === "admin" && (
            <Field
              name="currentPassword"
              title="Your current admin password"
              type="password"
            />
          )}
          <button
            className="outline"
            type="button"
            onClick={() => open(undefined)}
          >
            Cancel
          </button>
        </Form>
      )}
      <div className="panel flowColumn">
        <div className="peopleTools">
          <input
            aria-label="Search accounts"
            placeholder="Search name, email or phone"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
          <select
            aria-label="Account status"
            value={status}
            onChange={(e) => {
              filter(e.target.value);
              go(0);
            }}
          >
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <button
            className="outline"
            onClick={() => {
              sort(!reverse);
              go(0);
            }}
          >
            Name {reverse ? "↓" : "↑"}
          </button>
          <button onClick={() => show({ role })}>Add {role}</button>
        </div>
        {!matches.length && <p>No matching accounts</p>}
        {matches.slice(current * 6, current * 6 + 6).map((p) => {
          const locked = busy(p);
          return (
            <article key={p.id} className="personLine">
              <div>
                <strong>{p.name}</strong>
                <small>
                  {p.active ? "Active" : "Inactive"} · {p.role}
                  {p.id === user.id ? " · You" : ""}
                </small>
              </div>
              <div>
                <a href={"mailto:" + p.email}>{p.email}</a>
                <small>{p.phone || "No phone on file"}</small>
              </div>
              <div className="row">
                {p.id === user.id ? (
                  <a href="/admin/dashboard/profile">Edit profile →</a>
                ) : (
                  <>
                    <button
                      className="outline"
                      onClick={() => show({ role, account: p })}
                    >
                      Edit
                    </button>
                    {(!tickets(p).length || p.active) && (
                      <button
                        className="outline"
                        disabled={locked}
                        onClick={() => show({ role, account: p, remove: true })}
                      >
                        {tickets(p).length ? "Deactivate" : "Delete"}
                      </button>
                    )}
                  </>
                )}
              </div>
              {locked && (
                <small>Open pickups must be resolved before deactivation</small>
              )}
            </article>
          );
        })}
        <div className="row">
          <button disabled={!current} onClick={() => go(current - 1)}>
            Previous
          </button>
          <span>
            {current + 1} / {last + 1}
          </span>
          <button disabled={current === last} onClick={() => go(current + 1)}>
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
