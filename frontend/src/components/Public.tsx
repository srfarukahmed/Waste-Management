import { useState } from "react";
import { motion } from "motion/react";
import {
  ClipboardList,
  CheckCheck,
  Truck,
  Wallet,
  Recycle,
  ArrowUpRight,
  Menu,
} from "lucide-react";
import { api, Data, home, money, Person } from "../lib";
import { Brand, Form, Field } from "./Common";
const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@loopkind.example";
const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE || "+1 202 555 0147";
const links = (
  <>
    <a href="/">Home</a>
    <a href="/about">About Us</a>
    <a href="/services">Services</a>
    <a href="/waste-categories">Categories</a>
  </>
);
export function Profile({ user }: { user: Person }) {
  return (
    <details>
      <summary>
        {user.image && <img className="avatar" src={user.image} alt="" />}
        {user.name}
      </summary>
      <div className="dropdown-content panel flowColumn">
        <a href={home(user.role) + "/profile"}>Profile</a>
        <button
          onClick={async () => {
            await api("/auth/sign-out", {}, false);
            location.assign("/");
          }}
        >
          Logout
        </button>
      </div>
    </details>
  );
}
function Login({ register }: { register: boolean }) {
  const [err, set] = useState("");
  return (
    <main className="narrow">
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
      <button
        className="outline"
        onClick={async () => {
          try {
            const { url } = await api(
              "/auth/sign-in/social",
              { provider: "google", callbackURL: location.origin + "/welcome" },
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
      <p role="alert">{err}</p>
      <a href={register ? "/login" : "/register"}>
        {register ? "Already registered? Login" : "Create an account →"}
      </a>
    </main>
  );
}
