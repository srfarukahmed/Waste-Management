import "dotenv/config";
import { gateway, type Pools } from "./gateway.js";
const mode = process.env.SERVICE || "all";
const port = Number(process.env.PORT || 4000);
// Single-use administrator provisioning. Never grant an existing account a new role.
if (mode === "all" && process.env.INITIAL_ADMIN) {
  const { users } = await import("./db.js");
  const { provision } = await import("./auth.js");
  if (!(await users.findOne({ role: "admin" }))) {
    const candidate = JSON.parse(process.env.INITIAL_ADMIN);
    if (await users.findOne({ email: candidate.email }))
      console.warn("Administrator setup skipped: email already registered");
    else await provision(candidate, "admin");
  }
  delete process.env.INITIAL_ADMIN;
}
const pools: Pools = {
  identity: [],
  operations: [],
  integrations: [],
  billing: [],
};
let local = process.env.SMOKE_TEST ? 4500 : 4100;
for (const name of Object.keys(pools) as (keyof Pools)[]) {
  if (mode === "gateway") {
    const urls = process.env[name.toUpperCase() + "_URLS"];
    if (!urls) throw Error("Missing upstream for " + name);
    pools[name] = urls.split(",").map((url) => new URL(url.trim()).origin);
  } else if (mode === "all" || mode === name) {
    const { [name]: service } = await import(
      "./" + (name === "identity" ? "auth" : name) + ".js"
    );
    if (mode === name) service.listen(port, "0.0.0.0");
    else
      for (let i = 0; i < (name === "operations" ? 2 : 1); i++) {
        service.listen(++local, "127.0.0.1");
        pools[name].push("http://127.0.0.1:" + local);
      }
  }
}
if (mode === "gateway" || mode === "all")
  gateway(pools).listen(port, "0.0.0.0");
console.log("Loopkind", mode, port);
