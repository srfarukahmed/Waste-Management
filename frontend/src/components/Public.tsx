import { Theme } from "./Theme";
import { AreaMap } from "./AreaMap";
import { useState, useEffect, useRef } from "react";
import { Intro, Estimate } from "./Home";
import {
  Globe,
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
      <header id="top">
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
                    <p>
                      {index
                        ? c.description
                            .replace(/\.\s+/g, " · ")
                            .replace(/\.$/, "")
                        : c.description}
                    </p>
                    <b>{money(c.price)} / kg</b>
                    <details open={!index}>
                      <summary>Learn more</summary>Accepted items ·{" "}
                      {c.examples?.replace(/\.$/, "")}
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
                <h2>Know where it goes</h2>
                <div className="cards">
                  {[
                    "Plan around your day|Suggest a time and get a confirmed collection slot",
                    "Pay by weight|Your rate stays fixed from booking to checkout",
                    "See your impact|Review recyclable and residual weights after sorting",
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
                        <span className="stepNo">0{i + 1}</span>
                        <Icon size={29} />
                        <h3>
                          {
                            [
                              "Book a pickup",
                              "Get approval",
                              "Meet your crew",
                              "Pay the fee",
                              "Track recycling",
                            ][i]
                          }
                        </h3>
                        <p>
                          {
                            [
                              "Select materials and add a pickup address",
                              "An admin reviews your request and assigns an operator",
                              "Your operator confirms a time and weighs each material",
                              "Check the final weight and pay through Stripe test checkout",
                              "Review the recycled and residual quantities in your dashboard",
                            ][i]
                          }
                        </p>
                      </article>
                    ),
                  )}
                </div>
              </section>
              <section className="dark">
                <small>Recycling awareness</small>
                <h2>Keep it clean and dry</h2>
                <p>
                  Empty containers and separate wet materials from paper to
                  reduce contamination and keep more resources in circulation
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
                {[
                  [
                    "Where do you collect?",
                    "Check the service area map above for the currently available neighbourhoods in Dhaka",
                  ],
                  [
                    "How can I check the price?",
                    "Choose a material and enter its estimated weight in the pickup calculator",
                  ],
                  [
                    "Can I combine materials?",
                    "Yes, select multiple categories in one request and add a weight and photo for each",
                  ],
                  [
                    "How should I prepare my pickup?",
                    "Keep paper dry, empty containers and separate each material before your operator arrives",
                  ],
                  [
                    "Can I choose a collection time?",
                    "Select a preferred date and time slot when booking, then check the confirmed schedule in your dashboard",
                  ],
                  [
                    "How do I track my request?",
                    "Open Requests in your dashboard and select the request number to see its progress",
                  ],
                  [
                    "Can I cancel?",
                    "Open your request and choose Cancel while it is still eligible, before collection",
                  ],
                  [
                    "When do I pay?",
                    "After the operator confirms the measured weight, open the request and choose Pay Now",
                  ],
                  [
                    "Is the checkout a real charge?",
                    "This site uses Stripe test mode, so use a test card only and no real funds will move",
                  ],
                  [
                    "Where can I see my recycling results?",
                    "Open the completed request to see the recycled and residual weight of each material",
                  ],
                ].map(([q, a]) => (
                  <details key={q} name="questions">
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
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
      <footer className="dark siteFoot">
        <div className="footGrid">
          <div>
            <Brand />
            <p>
              Doorstep pickup and recycling for homes and businesses across
              Dhaka
            </p>
            <a className="footAction" href={pickup}>
              Request a pickup <ArrowUpRight size={17} />
            </a>
          </div>
          <div className="flowColumn">
            <b>Explore</b>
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
            <div>
              Email: <a href={"mailto:" + email}>{email}</a>
            </div>
            <div>
              Phone:{" "}
              <a href={"tel:" + dialNumber}>
                {dialNumber.replace(/^\+8801/, "+88 01")}
              </a>
            </div>
            <div className="socialRow">
              <a
                href={
                  process.env.NEXT_PUBLIC_FACEBOOK_URL ||
                  "https://www.facebook.com/farukahmed011/"
                }
                aria-label="Facebook"
                title="Facebook"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M24 12a12 12 0 1 0-13.875 11.854v-8.385H7.078V12h3.047V9.356c0-3.008 1.792-4.67 4.533-4.67 1.312 0 2.686.235 2.686.235v2.953h-1.514c-1.49 0-1.955.925-1.955 1.874V12h3.328l-.532 3.469h-2.796v8.385A12 12 0 0 0 24 12Z" />
                </svg>
              </a>
              <a
                href={
                  process.env.NEXT_PUBLIC_GITHUB_URL ||
                  "https://github.com/srfarukahmed"
                }
                aria-label="GitHub"
                title="GitHub"
                target="_blank"
                rel="noopener noreferrer"
              >
                <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38l-.01-1.49c-2.23.48-2.7-.95-2.7-.95-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.81.06 1.23.83 1.23.83.72 1.22 1.88.87 2.34.66.07-.52.28-.87.51-1.07-1.78-.2-3.65-.89-3.65-3.96 0-.88.31-1.59.83-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.7 7.7 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.52.56.83 1.27.83 2.15 0 3.08-1.88 3.76-3.66 3.96.29.25.54.74.54 1.5v2.18c0 .21.14.45.55.38A8 8 0 0 0 8 0Z" />
                </svg>
              </a>
              <a
                href={
                  process.env.NEXT_PUBLIC_WEBSITE_URL ||
                  "https://faruk-webcraft.vercel.app/"
                }
                aria-label="Website"
                title="Website"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Globe aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
        <div className="footBase">
          <span>© {new Date().getFullYear()} LoopKind</span>
          <a href="#top">Back to top ↑</a>
        </div>
      </footer>
    </>
  );
}
