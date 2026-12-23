import { Theme } from "./Theme";
import { AreaMap } from "./AreaMap";
import { useState, useEffect, useRef } from "react";
import { Intro, Estimate } from "./Home";
import {
  ClipboardList,
  CheckCheck,
  Truck,
  Wallet,
  Recycle,
  ArrowUpRight,
  Menu,
  ChevronDown,
  UserRound,
  LogOut,
} from "lucide-react";
import { api, Data, home, money, Person } from "../lib";
import { Brand, Form, Field } from "./Common";
const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "srfarukahmed@gmail.com";
const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE || "01759242434";
const dialNumber = phone
  .replace(/[^+0-9]/g, "")
  .replace(/^01(\d{9})$/, "+8801$1");
const links = (
  <>
    <a href="/">Home</a>
    <a href="/about">About Us</a>
    <a href="/services">Services</a>
    <a href="/waste-categories">Categories</a>
  </>
);
export function Profile({ user }: { user: Person }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const profile = home(user.role) + "/profile";
  useEffect(() => {
    function close(e: Event) {
      if (!ref.current?.contains(e.target as Node))
        ref.current?.removeAttribute("open");
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, []);
  return (
    <details
      className="accountMenu"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          ref.current?.removeAttribute("open");
          ref.current?.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label={"Profile menu for " + user.name}>
        {user.image ? (
          <img className="avatar" src={user.image} alt="" />
        ) : (
          <b>
            {user.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((n) => n[0])
              .join("")
              .toUpperCase()}
          </b>
        )}
        <span>{user.name}</span>
        <ChevronDown size={15} />
      </summary>
      <div
        className="dropdown-content panel flowColumn"
        onClick={() => ref.current?.removeAttribute("open")}
      >
        <a href={profile}>
          <UserRound size={17} />
          Profile
        </a>

        <button
          onClick={async () => {
            await api("/auth/sign-out", {}, false);
            location.assign("/");
          }}
        >
          <LogOut size={17} /> Logout
        </button>
      </div>
    </details>
  );
}
function Login({ register, google }: { register: boolean; google?: boolean }) {
  const [err, set] = useState("");
  return (
    <main className="narrow">
      {typeof window !== "undefined" &&
        location.search.includes("google=failed") && (
          <p role="alert">
            Google sign-in did not complete. If you already use a password, log
            in with it first and choose Connect Google in your profile.
          </p>
        )}
      <h2>{register ? "Create your account" : "Welcome back"}</h2>
      <Form
        submit={register ? "Register" : "Login"}
        action={async (v) => {
          await api(register ? "/register" : "/auth/sign-in/email", v, false);
          location.assign("/welcome");
        }}
      >
        {register && (
          <>
            <Field name="name" title="Full name" />
            <Field name="phone" type="tel" />
          </>
        )}
        <Field name="email" type="email" />
        <Field
          name="password"
          type="password"
          title="Password · 8+ characters"
        />
      </Form>
      {google && (
        <button
          className="outline"
          onClick={async () => {
            try {
              const { url } = await api(
                "/auth/sign-in/social",
                {
                  provider: "google",
                  callbackURL: location.origin + "/welcome",
                  errorCallbackURL: location.origin + "/login?google=failed",
                },
                false,
              );
              location.assign(url);
            } catch (e) {
              set(String(e));
            }
          }}
        >
          Continue with Google
        </button>
      )}
      <p role="alert">{err}</p>
      <a href={register ? "/login" : "/register"}>
        {register ? "Already registered? Login" : "Create an account →"}
      </a>
    </main>
  );
}
const info: Record<string, string[]> = {
  "/about": [
    "About LoopKind",
    "We connect households and businesses with local pickup crews. Every collection is weighed, priced and tracked through sorting so you can see how much was recovered.",
  ],
  "/privacy": [
    "Privacy policy",
    "Google sign-in uses your Google account ID, name, email and profile picture to authenticate you and manage your LoopKind profile. We store account and pickup records in MongoDB Atlas. We use contact details, addresses and uploaded images to coordinate collections. Vercel and Render host the service. Stripe processes test payments. The area map loads from OpenStreetMap. Our built-in guide answers chat questions locally on our server unless you opt into Gemini (18+). Google may review messages and responses and use them for model training. Switching modes starts a new conversation. Keep personal information out of chat. For access or deletion requests, email srfarukahmed@gmail.com.",
  ],
  "/terms": [
    "Terms and conditions",
    "Book only accepted materials and provide accurate details. Estimates use your requested weights. Final charges use measured weights and the rates saved at booking. You can cancel before collection begins.",
  ],
  "/403": ["Access denied", "Your account cannot open this page."],
  "/401": ["Unauthorized", "Please log in to continue."],
  "/server-error": ["500 · Service unavailable", "Try again in a moment."],
};
export function Public({
  path,
  user,
  data,
}: {
  path: string;
  user?: Person;
  data: Data;
}) {
  const [open, toggle] = useState(false);
  const pickup = user
    ? user.role === "customer"
      ? "/dashboard/request-pickup"
      : home(user.role)
    : "/login?pickup=1";
  const index = path === "/",
    services = path === "/services",
    auth = ["/login", "/register"].includes(path);
  const [title, copy] = info[path] || [
    "404 · Page not found",
    "We couldn’t find that page.",
  ];
  return (
    <>
      <header>
        <Brand />
        <nav className={open ? "expanded" : ""}>{links}</nav>
        <div className="row">
          <Theme />
          {user ? (
            <>
              <a href={home(user.role)}>Dashboard</a>
              <Profile user={user} />
            </>
          ) : (
            <>
              <a href="/login">Login</a>
              <a className="btn" href="/register">
                Register
              </a>
            </>
          )}
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => toggle(!open)}
          >
            <Menu />
          </button>
        </div>
      </header>
      {auth ? (
        <Login google={data.googleEnabled} register={path === "/register"} />
      ) : (
        <main className={index ? "landing" : "publicPage"}>
          {index && <Intro data={data} pickup={pickup} />}
          {index || services || path === "/waste-categories" ? (
            <section id="materials">
              <small>Collection guide</small>
              <h2>{services ? "Our services" : "Waste categories"}</h2>
              {services && (
                <p>
                  Choose a material for doorstep collection, weighing and
                  sorting. Combine multiple services in one pickup.
                </p>
              )}
              <div className="cards">
                {data.categories.map((c) => (
                  <article key={c.id} id={c.id} className="panel flowColumn">
                    {c.image?.endsWith("/images/6b2a7b82b0b4e004fe0138de") ? (
                      <div
                        className="cover organicMark"
                        role="img"
                        aria-label={c.name}
                      >
                        <Recycle size={80} />
                      </div>
                    ) : (
                      <img
                        loading="lazy"
                        className="cover"
                        src={c.image}
                        alt={c.name}
                      />
                    )}
                    <h3>{c.name}</h3>
                    <p>{c.description}</p>
                    <b>{money(c.price)} / kg</b>
                    <details open={!index}>
                      <summary>Learn more</summary>Accepted items · {c.examples}
                    </details>
                    <a className="btn" href={pickup}>
                      Request Pickup
                    </a>
                  </article>
                ))}
              </div>
              {!data.categories.length && <p>No active services listed yet.</p>}
            </section>
          ) : (
            <section>
              <h2>{title}</h2>
              <p>{copy}</p>
              <a className="btn" href={path === "/401" ? "/login" : "/"}>
                {path === "/401" ? "Login" : "Return home"}
              </a>
            </section>
          )}
          {index && (
            <>
              <Estimate data={data} pickup={pickup} />
              <section className="mint">
                <small>Why choose us?</small>
                <h2>Know where it goes.</h2>
                <div className="cards">
                  {[
                    "Plan around your day|Suggest a time and get a confirmed collection slot.",
                    "Pay by weight|Your rate stays fixed from booking to checkout.",
                    "See your impact|Review recyclable and residual weights after sorting.",
                  ].map((t) => (
                    <div key={t}>
                      <h3>{t.split("|")[0]}</h3>
                      {t.split("|")[1]}
                    </div>
                  ))}
                </div>
              </section>
              <section>
                <small>From request to recycling</small>
                <h2>How it works</h2>
                <div className="stepsGrid">
                  {[ClipboardList, CheckCheck, Truck, Wallet, Recycle].map(
                    (Icon, i) => (
                      <article key={i} className="panel">
                        <Icon />
                        <h3>
                          {i + 1}.{" "}
                          {
                            [
                              "Book a pickup",
                              "Get approval",
                              "Meet your crew",
                              "Pay the fee",
                              "Track sorting & recycling",
                            ][i]
                          }
                        </h3>
                      </article>
                    ),
                  )}
                </div>
              </section>
              <section className="dark">
                <small>Recycling awareness</small>
                <h2>Keep it clean and dry.</h2>
                <p>
                  Empty containers and separate wet materials from paper to
                  reduce contamination and keep more resources in circulation.
                </p>
              </section>
              <section id="areas">
                <small>Service coverage</small>
                <h2>Where we collect</h2>
                <AreaMap areas={data.areas} />
              </section>
              <section className="faqs">
                <small>Before you book</small>
                <h2>Common questions</h2>
                <details>
                  <summary>Can I cancel?</summary>Yes, until collection begins.
                  Open My requests and choose Cancel.
                </details>
                <details>
                  <summary>When do I pay?</summary>After weighing, open your
                  request and select Pay Now.
                </details>
                <details>
                  <summary>Can I combine materials?</summary>Yes. Select each
                  material, estimate its weight and add a photo for each
                  category in the same request.
                </details>
                <details>
                  <summary>Where can I see my recycling results?</summary>Open
                  your completed request to see the recycled and residual weight
                  for each processed material.
                </details>
              </section>
              <section className="finish">
                <Recycle size={48} />
                <h2>Ready for your next pickup?</h2>
                <a className="btn" href={pickup}>
                  Request Waste Pickup <ArrowUpRight size={19} />
                </a>
              </section>
            </>
          )}{" "}
        </main>
      )}
      <footer className="dark cards">
        <div>
          <Brand />
          <p>
            Doorstep pickup and recycling for homes and businesses across Dhaka.
          </p>
          © {new Date().getFullYear()} LoopKind
        </div>
        <div className="flowColumn">
          {links}
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms and Conditions</a>
        </div>
        <div className="flowColumn">
          <b>Materials</b>
          {data.categories.map((c) => (
            <a key={c.id} href={"/waste-categories#" + c.id}>
              {c.name}
            </a>
          ))}
        </div>
        <div className="flowColumn">
          <b>Contact us</b>
          <a href={"mailto:" + email}>{email}</a>
          <a href={"tel:" + dialNumber}>{phone}</a>
          <a
            href={
              process.env.NEXT_PUBLIC_FACEBOOK_URL ||
              "https://www.facebook.com/"
            }
          >
            Facebook
          </a>
          <a
            href={
              process.env.NEXT_PUBLIC_INSTAGRAM_URL ||
              "https://www.instagram.com/"
            }
          >
            Instagram
          </a>
        </div>
      </footer>
    </>
  );
}
