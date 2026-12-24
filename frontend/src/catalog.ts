import { api, type Data } from "./lib";
const key = "loopkind:public-catalog:v3";
// Only the anonymous, public catalogue is reusable. Booking and checkout always
// use the authenticated dashboard response and server-side prices.
export function cachedCatalog(): { data: Data; fresh: boolean } | undefined {
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!cached?.data?.version) return;
    const age = Date.now() - cached?.at;
    if (
      age >= 0 &&
      age < 120000 &&
      Array.isArray(cached.data?.categories) &&
      Array.isArray(cached.data?.areas)
    )
      return { data: cached.data, fresh: age < 30000 };
  } catch {}
}
export async function refreshCatalog(): Promise<Data> {
  const data = await api("/catalog", undefined, false);
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
  } catch {}
  return data;
}
