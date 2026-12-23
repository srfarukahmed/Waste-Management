import { useEffect, useState } from "react";
import { api, Data, Person } from "./lib";
import { refreshCatalog } from "./catalog";
const event = "loopkind:refresh";
export function notifyUpdate(message: string) {
  window.dispatchEvent(new CustomEvent(event, { detail: message }));
}

export function useLiveData(
  locked: boolean,
  initial: Data | undefined,
  user: Person | undefined,
  update: (v: Data) => void,
  login: (u: Person) => void,
) {
  const [notice, display] = useState("");
  const ready = !!initial,
    version = initial?.version,
    id = user?.id;
  useEffect(() => {
    if (!ready) return;
    let active = true,
      busy = false,
      queued = false,
      missed = false;
    let controller: AbortController | undefined;
    let timer: number, toast: number;
    const schedule = (delay: number) => {
      clearTimeout(timer);
      if (active && !document.hidden) timer = window.setTimeout(listen, delay);
    };
    async function refresh() {
      if (!active) return;
      if (busy) {
        queued = true;
        return;
      }
      busy = true;
      try {
        const next: Data = locked
          ? await api("/dashboard")
          : await refreshCatalog();
        if (!active) return;
        if (locked && next.viewer) {
          if (next.viewer.id !== id) {
            location.replace("/login");
            return;
          }
          login(next.viewer);
        }
        update(next);
        if (missed) display("");
        missed = false;
      } catch (e) {
        if (!active) return;
        if (
          locked &&
          ((e as { status?: number }).status === 401 ||
            (e as Error).message === "Please log in again")
        ) {
          location.replace("/login");
          return;
        }
        missed = true;
        display("Unable to sync · Retrying automatically");
      } finally {
        busy = false;
        if (queued && active) {
          queued = false;
          void refresh();
        }
      }
    }
    async function listen() {
      if (!active || document.hidden) return;
      controller = new AbortController();
      try {
        const params = new URLSearchParams({
          scope: locked ? "dashboard" : "catalog",
          since: version || "",
        });
        const response = await fetch("/api/changes?" + params, {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(23000),
          ]),
        });
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!active) return;
        if (!version || result.version !== version || missed) await refresh();
        schedule(version ? 600 : 7000);
      } catch {
        if (!active || document.hidden) return;
        await refresh();
        schedule(6500);
      }
    }
    const change = (e: Event) => {
      display((e as CustomEvent).detail);
      clearTimeout(toast);
      toast = window.setTimeout(() => {
        if (!missed) display("");
      }, 3000);
      void refresh();
    };
    const resume = () => {
      if (!document.hidden) {
        controller?.abort();
        void refresh();
        schedule(500);
      } else {
        controller?.abort();
        clearTimeout(timer);
      }
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) resume();
    };
    window.addEventListener(event, change);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", resume);
    const fallback = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    void listen();
    return () => {
      active = false;
      clearTimeout(timer);
      controller?.abort();
      window.clearInterval(fallback);
      window.removeEventListener(event, change);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [ready, locked, id, version, update, login]);
  return notice;
}
