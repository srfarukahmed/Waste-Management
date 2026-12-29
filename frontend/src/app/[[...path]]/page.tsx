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
export default function Page() {
  const path = usePathname(),
    [data, set] = useState<Data>(),
    [user, login] = useState<Person>(),
    [paymentWarning, warn] = useState(""),
    [err, fail] = useState("");
  const locked = /^\/(admin|operator|dashboard)(\/|$)/.test(path);
  const awaitingApi = process.env.NEXT_PUBLIC_AWAITING_API === "true";
  const notice = useLiveData(locked, data, user, set, login);
  useEffect(() => {
    if (awaitingApi) return;
    let active = true;
    const controller = new AbortController();
    const busy = "Too many requests. Please wait before trying again.";
    (async () => {
      try {
        if (location.search.includes("pickup=1"))
          sessionStorage.setItem("pickup", "1");
        const cached =
          !locked && !["/login", "/welcome", "/register"].includes(path)
            ? cachedCatalog()
            : undefined;
        if (cached) set(cached.data);
        const catalog = locked
          ? null
          : cached?.fresh
            ? cached.data
            : refreshCatalog(controller.signal).catch((error) =>
                Error(
                  error?.status === 429
                    ? busy
                    : "Catalogue unavailable. Please try again.",
                ),
              );
        const sessionResponse = await loadInitialData(
          "/auth/get-session",
          controller.signal,
        );
        if (sessionResponse.status === 429 && (locked || path === "/welcome"))
          throw Error(busy);
        const session = sessionResponse.ok ? await sessionResponse.json() : null;
        if (!active) return;
        if (session?.user) {
          const me: Person = await api("/me");
          if (!active) return;
          login(me);
          if (["/login", "/register", "/welcome"].includes(path)) {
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
        const response: Data | Error = locked
          ? await api("/dashboard")
          : await catalog;
        if (!active) return;
        if (response instanceof Error) {
          if (cached) return;
          throw response;
        }
        if (
          response.requests?.some(
            (x) => path.endsWith("/" + x.id) && x.payment === "PAID",
          )
        )
          warn("");
        set(response);
      } catch (e) {
        if (active) fail(String(e));
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [path, locked, awaitingApi]);
  if (awaitingApi) {
    if (locked || ["/login", "/register", "/welcome"].includes(path))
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
        <Public
          path={path}
          data={{
            categories: [],
            areas: [],
            operators: [],
            centers: [],
            requests: [],
            alerts: [],
            stats: {},
            charts: {},
          }}
        />
      </>
    );
  }
  if (err)
    return (
      <main>
        <h2>Unable to load</h2>
        <p role="alert">{err}</p>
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
  if (!data) return <Loading />;
  return (
    <>
      {locked && user ? (
        <Dashboard path={path} data={data} user={user} />
      ) : (
        <Public path={path} data={data} user={user} />
      )}
      {paymentWarning &&
        !data.requests?.some(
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
