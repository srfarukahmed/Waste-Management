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
// A single transaction updates both existing identities and their pickup snapshots.
if (mode === "all" && process.env.LOOPKIND_LOGIN_MOVE) {
  const { db, users, Pickup } = await import("./db.js");
  const { ObjectId } = await import("mongodb");
  const { z } = await import("zod");
  const move = z.object({
    id: z.string().regex(/^[a-f0-9]{24}$/),
    from: z.email().endsWith("@loopkind.example"),
    role: z.enum(["customer", "operator"]),
    to: z.email()
  });
  const moves = z.array(move).length(2).parse(JSON.parse(process.env.LOOPKIND_LOGIN_MOVE));
  const session = db.client.startSession();
  try {
    await session.withTransaction(async () => {
      for (const {id, from, role, to} of moves) {
        const _id = new ObjectId(id);
        if (to !== role + "@loopkind.com") throw Error("Unexpected destination");
        const current = await users.findOne({_id,role,active:true},{session});
        if (current?.email===to) continue;
        if (current?.email!==from || await users.findOne({email:to},{session})) throw Error("Identity conflict");
        if (await db.collection("account").findOne({userId:_id,providerId:{$ne:"credential"}},{session})) throw Error("Social login present");
        await users.updateOne({_id,role,email:from},{$set:{email:to,emailVerified:false,updatedAt:new Date()}},{session});
        await Pickup.collection.updateMany({[role+".id"]:id,[role+".email"]:from},{$set:{[role+".email"]:to}},{session});
        await db.collection("session").deleteMany({userId:_id},{session});
      }
    });
    console.log("LoopKind login move complete");
  } finally {await session.endSession()}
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
console.log("LoopKind", mode, port);
