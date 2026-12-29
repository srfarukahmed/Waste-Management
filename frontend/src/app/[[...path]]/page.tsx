"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api, Data, home, loadInitialData, Person } from "../../lib";
import { Public } from "../../components/Public";
import { Dashboard } from "../../components/Dashboard";
import { Chat } from "../../components/Common";
import { cachedCatalog, refreshCatalog } from "../../catalog";
import { useLiveData } from "../../sync";
import Loading from "../loading";

// Display only. Never give this placeholder to live sync or a private route.
const emptyPublic: Data = {
  categories: [],
  areas: [],
  operators: [],
  centers: [],
  requests: [],
  alerts: [],
  stats: {},
  charts: {},
};
const busy = "Too many requests. Please wait before trying again.";

export default function Page() {
  const path = usePathname();
  return <Route key={path} path={path} />;
}

function Route({ path }: { path: string }) {
  const [data, set] = useState<Data>(),
    [user, login] = useState<Person>(),
    [paymentWarning, warn] = useState(""),
    [catalogError, reportCatalog] = useState(""),
    [checked, markChecked] = useState(false),
    [err, fail] = useState("");
  const locked = /^\/(admin|operator|dashboard)(\/|$)/.test(path);
  const auth = ["/login", "/register", "/welcome"].includes(path);
  const browsing = !locked && !auth;
  const awaitingApi = process.env.NEXT_PUBLIC_AWAITING_API === "true";
  const notice = useLiveData(locked, auth ? undefined : data, user, set, login);

  // Browsing must not wait for the session or a sleeping API.
  useEffect(() => {
    if (awaitingApi || locked || path === "/welcome") return;
    const cached = browsing ? cachedCatalog() : undefined;
    if (cached) set(cached.data);
    if (cached?.fresh) return;
    const controller = new AbortController();
    const { signal } = controller;
    refreshCatalog(signal).then(
      (catalog) => {
        if (!signal.aborted) set(catalog);
      },
      (error) => {
        if (signal.aborted || cached) return;
        reportCatalog(
          error?.status === 429
            ? busy
            : "We couldn't load the collection guide.",
        );
      },
    );
    return () => controller.abort();
  }, [path, locked, browsing, awaitingApi]);

  useEffect(() => {
    if (awaitingApi) return;
    let active = true;
    const controller = new AbortController();
    (async () => {
      try {
        if (location.search.includes("pickup=1"))
          sessionStorage.setItem("pickup", "1");
        const sessionResponse = await loadInitialData(
          "/auth/get-session",
          controller.signal,
        );
        if (sessionResponse.status === 429) throw Error(busy);
        if (sessionResponse.status >= 500)
          throw Error("We couldn't check your session. Please try again.");
        const session = sessionResponse.ok
          ? await sessionResponse.json()
          : null;
        if (!active) return;
        if (session?.user) {
          const me: Person = await api("/me");
          if (!active) return;
          login(me);
          if (auth) {
            const pickup = sessionStorage.getItem("pickup");
            sessionStorage.removeItem("pickup");
            return location.replace(
              pickup && me.role === "customer"
                ? "/dashboard/request-pickup"
                : home(me.role) + "?welcome",
            );
          }
          if (locked && path.split("/")[1] !== home(me.role).split("/")[1])
            return location.replace("/403");
        } else if (locked || path === "/welcome")
          return location.replace("/login");
        if (!locked) {
          if (auth) markChecked(true);
          return;
        }
        const result = new URLSearchParams(location.search).get("result");
        if (result && /^\/dashboard\/requests\/[a-f0-9]{24}$/.test(path))
          await api(path.slice(10) + "/pay", {
            result,
            cancelRef: new URLSearchParams(location.search).get("cancel_ref"),
            sessionId: new URLSearchParams(location.search).get("session_id"),
          }).catch(() =>
            warn(
              "Checkout could not be verified. Check the payment status before retrying.",
            ),
          );
        const response: Data = await api("/dashboard");
        if (!active) return;
        if (
          response.requests?.some(
            (x) => path.endsWith("/" + x.id) && x.payment === "PAID",
          )
        )
          warn("");
        set(response);
      } catch (e) {
        if (active && !browsing) fail(String(e));
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [path, locked, auth, browsing, awaitingApi]);
  if (awaitingApi) {
    if (!browsing)
      return (
        <main className="narrow">
          <h2>Online booking opens soon</h2>
          <p>
            Sign-in, registration and pickup requests are temporarily
            unavailable.
          </p>
          <a className="btn" href="/">
            Return home
          </a>
        </main>
      );
    return (
      <>
        <p
          role="status"
          style={{ margin: "0 auto", padding: "10px", textAlign: "center" }}
        >
          Preview · Online booking and account access are coming soon.
        </p>
        <Public path={path} data={emptyPublic} />
      </>
    );
  }
  if (err || (auth && catalogError))
    return (
      <main>
        <h2>Unable to load</h2>
        <p role="alert">{err || catalogError}</p>
        <button onClick={() => location.reload()}>Retry</button>
        <button
          onClick={async () => {
            await api("/auth/sign-out", {}, false);
            location.replace("/login");
          }}
        >
          Sign out
        </button>
      </main>
    );
  if (locked && (!data || !user)) return <Loading />;
  if (auth && (!checked || !data)) return <Loading />;
  return (
    <>
      {locked && user && data ? (
        <Dashboard path={path} data={data} user={user} />
      ) : (
        <Public
          path={path}
          data={data ?? emptyPublic}
          user={user}
          loading={!data && !catalogError}
          catalogError={catalogError}
        />
      )}
      {paymentWarning &&
        !data?.requests?.some(
          (r) => path.endsWith("/" + r.id) && r.payment === "PAID",
        ) && (
          <p role="alert" className="panel fixed bottom-4 left-4">
            {paymentWarning}
          </p>
        )}
      {notice && (
        <div role="status" className="syncNote">
          {notice}
        </div>
      )}
      <Chat />
    </>
  );
}
