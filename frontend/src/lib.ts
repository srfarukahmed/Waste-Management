export type Role = "admin" | "customer" | "operator";
export interface Person {
  id: string;
  role: Role;
  name: string;
  phone: string;
  email: string;
  image?: string;
  active: boolean;
}
export interface Entry {
  id: string;
  name: string;
  description: string;
  image: string;
  price: number;
  examples: string;
  city: string;
  active: boolean;
  email: string;
  phone: string;
}
export interface Item extends Entry {
  estimated: number;
  actual?: number;
  note: string;
  photo: string;
  recycled?: number;
  residual?: number;
  center?: string;
  processing: string;
  remarks?: string;
}
export interface Ticket {
  id: string;
  number: string;
  status: string;
  payment: string;
  customer: Person;
  operator?: Person;
  items: Item[];
  address: string;
  area: Entry;
  date: string;
  slot: string;
  instructions: string;
  scheduled?: string;
  time?: string;
  minimumFee?: number;
  minimumAcceptedAt?: string;
  checkout?: string;
  checkoutGroup?: string[];
  estimated: number;
  final?: number;
  notes?: string;
  proof?: string;
  reason?: string;
  createdAt: string;
  collectedAt?: string;
  history: { status: string; at: string }[];
  transactions: {
    id: string;
    amount: number;
    method: string;
    gatewayId?: string;
    at: string;
    status: string;
  }[];
}
export const stripeLimit =
  "Stripe may decline payments below the equivalent of US$0.50. The taka limit varies with exchange rates. Combine your unpaid bills or wait for another pickup. No surcharge.";
export type Data = {
  directory?: Person[];
  maxFee?: number;
  version?: string;
  viewer?: Person;
  googleEnabled?: boolean;
  stripeEnabled?: boolean;
  categories: Entry[];
  areas: Entry[];
  operators: Entry[];
  centers: Entry[];
  requests: Ticket[];
  alerts: { eventId: string; text: string; at: string; id: string }[];
  stats: Record<string, number>;
  charts: Record<string, { name: string; value: number }[]>;
};
export const base = (role: Role) => (role === "customer" ? "" : "/" + role);
export const home = (role: Role) => base(role) + "/dashboard";
export const money = (n?: number) =>
  n == null
    ? "—"
    : "৳" +
      n.toLocaleString("en-BD", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
export function weightCharge(items: { price: number; kg: number }[]) {
  return (
    Math.round(
      items.reduce(
        (n, x) => n + Math.round(x.price * 100) * Math.round(x.kg * 100),
        0,
      ) / 100,
    ) / 100
  );
}
export const label = (s: string) => s.replaceAll("_", " ").toLowerCase();
export const today = () =>
  new Date(Date.now() + 21600000).toISOString().slice(0, 10);

// Only retry the two read-only requests made when opening a page.
export async function loadInitialData(
  path: "/catalog" | "/auth/get-session",
  signal: AbortSignal,
): Promise<Response> {
  const waits = [3000, 10000];
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const res = await fetch("/api" + path, { cache: "no-store", signal });
    if (![429, 502, 503, 504].includes(res.status) || attempt >= waits.length)
      return res;

    const hint = res.headers.get("Retry-After")?.trim();
    let delay = waits[attempt];
    if (hint) {
      const ms = /^\d+$/.test(hint)
        ? Number(hint) * 1000
        : Date.parse(hint) - Date.now();
      // Never retry sooner than requested or hold the page indefinitely.
      if (ms > 60000) return res;
      if (Number.isFinite(ms)) delay = Math.max(1000, ms);
    }
    await res.body?.cancel();
    await new Promise<void>((resolve, reject) => {
      signal.throwIfAborted();
      const abort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, delay);
      signal.addEventListener("abort", abort, { once: true });
    });
  }
}

export async function api(
  path: string,
  body?: unknown,
  secure = true,
): Promise<any> {
  const headers: Record<string, string> = {};
  if (secure) {
    const { token } = await api("/auth/token", undefined, false);
    if (!token) throw Error("Please log in again");
    headers.Authorization = "Bearer " + token;
  }
  if (body && !(body instanceof FormData))
    headers["Content-Type"] = "application/json";
  const res = await fetch("/api" + path, {
    method: body ? "POST" : "GET",
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    cache: "no-store",
  });
  return readApiResponse(path, res);
}

export async function readApiResponse(path: string, res: Response) {
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw Object.assign(
      Error(data?.message || "Service unavailable. Please try again."),
      { status: res.status },
    );
  if (path === "/dashboard" || path === "/catalog")
    data.version = res.headers.get("x-loopkind-version") || "";
  return data;
}
