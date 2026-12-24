import { Theme } from "./Theme";
import { useState, type ReactNode } from "react";
import {
  Bell,
  LayoutGrid,
  ClipboardList,
  Truck,
  Wallet,
  Recycle,
  Tags,
  Users,
  MapPin,
  Warehouse,
  PanelLeft,
  Search,
  ArrowUpRight,
  X,
  UserRound,
} from "lucide-react";
import { Data, Person, home } from "../lib";
import { Brand } from "./Common";
import { Profile } from "./Public";

const icons: Record<string, typeof Bell> = {
  dashboard: LayoutGrid,
  requests: ClipboardList,
  "request-pickup": Truck,
  payments: Wallet,
  recycling: Recycle,
  categories: Tags,
  accounts: Users,
  operators: Truck,
  areas: MapPin,
  centers: Warehouse,
  profile: UserRound,
  notifications: Bell,
};
export function Workspace({
  user,
  data,
  path,
  tabs,
  children,
}: {
  user: Person;
  data: Data;
  path: string;
  tabs: string[];
  children: ReactNode;
}) {
  const [closed, collapse] = useState(false),
    [drawer, open] = useState(false),
    [query, setQuery] = useState("");
  const dash = home(user.role),
    term = query.trim().toLowerCase();
  const pages = tabs.map((href) => {
    const key = href.split("/").pop()!;
    return { href, name: key.replace("-", " "), Icon: icons[key] };
  });
  const matches = term
    ? pages
        .filter((p) => p.name.includes(term))
        .map(({ href, name }) => ({ href, name }))
    : [];
  if (term)
    for (const r of data.requests) {
      if (matches.length >= 7) break;
      if (
        [
          r.number,
          r.customer?.name,
          r.area?.name,
          r.address,
          ...r.items.map((i) => i.name),
        ].some((x) => x?.toLowerCase().includes(term))
      )
        matches.push({
          href: tabs[1] + "/" + r.id,
          name: r.number + " · " + r.area.name,
        });
    }
  const customer = user.role === "customer";
  return (
    <div
      className={
        "shell workspace" +
        (closed ? " compact" : "") +
        (drawer ? " drawerOpen" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          open(false);
          setQuery("");
        }
      }}
    >
      {drawer && (
        <button
          className="shade"
          aria-label="Dismiss navigation"
          onClick={() => open(false)}
        />
      )}
      <div className="rail" id="navigation">
        <div className="railLogo">
          <Brand />
          <button
            className="plain mobileOnly"
            aria-label="Close navigation"
            onClick={() => open(false)}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Workspace">
          {pages.slice(0, -2).map(({ href, name, Icon }) => (
            <a
              key={href}
              title={name}
              aria-label={name}
              aria-current={
                path === href || (path.startsWith(href + "/") && href !== dash)
                  ? "page"
                  : undefined
              }
              href={href}
            >
              <Icon size={18} />
              <span>{name}</span>
            </a>
          ))}
          <a href="/" aria-label="Public site" title="Public site">
            <ArrowUpRight size={18} />
            <span>Public site</span>
          </a>
        </nav>
        <div className="railProfile">
          <Profile user={user} />
        </div>
      </div>
      <div>
        <div className="dashBar spread">
          <button
            className="plain desktopOnly"
            aria-label="Toggle sidebar"
            aria-expanded={!closed}
            aria-controls="navigation"
            onClick={() => collapse(!closed)}
          >
            <PanelLeft size={20} />
          </button>
          <button
            className="plain mobileOnly"
            aria-label="Open navigation"
            aria-expanded={drawer}
            aria-controls="navigation"
            onClick={() => open(true)}
          >
            <PanelLeft size={20} />
          </button>
          <div
            className="lookup"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setQuery("");
            }}
          >
            <Search size={18} />
            <input
              type="search"
              aria-label="Search workspace"
              placeholder="Search requests, areas, pages…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0])
                  location.assign(matches[0].href);
              }}
            />
            {term && (
              <div className="results">
                {matches.length
                  ? matches.map((m) => (
                      <a key={m.href} href={m.href}>
                        {m.name}
                      </a>
                    ))
                  : "No results"}
              </div>
            )}
          </div>
          <a
            className="action"
            aria-label={customer ? "Book pickup" : "View requests"}
            href={customer ? tabs[2] : tabs[1]}
          >
            <Truck size={17} />
            <span>{customer ? "Book pickup" : "View requests"}</span>
          </a>
          <a
            className="bell"
            aria-label={"Notifications (" + data.alerts.length + ")"}
            href={dash + "/notifications"}
          >
            <Bell size={22} />
            {data.alerts.length > 0 && <i />}
          </a>
          <Theme />
          <Profile user={user} />
        </div>
        <main className="flowColumn">{children}</main>
      </div>
    </div>
  );
}
