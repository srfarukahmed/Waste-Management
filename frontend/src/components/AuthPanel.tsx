import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  Phone,
  UserRound,
  Recycle,
} from "lucide-react";
import { api } from "../lib";
import { Form } from "./Common";

export function GoogleMark() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 18 18">
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.909c1.702-1.567 2.683-3.875 2.683-6.614Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.468-.806 5.957-2.181l-2.909-2.258c-.806.54-1.837.859-3.048.859-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.709a5.41 5.41 0 0 1 0-3.418V4.959H.957a9.01 9.01 0 0 0 0 8.082l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.441 1.346l2.581-2.58C13.464.892 11.426 0 9 0A9 9 0 0 0 .957 4.959l3.007 2.332C4.672 5.164 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}
export function AuthPanel({
  register,
  google,
}: {
  register: boolean;
  google?: boolean;
}) {
  const [show, reveal] = useState(false),
    [error, fail] = useState(
      location.search.includes("google=failed")
        ? "Google sign-in failed. If you already have a password, sign in and connect Google from Profile."
        : "",
    ),
    [pending, wait] = useState(false);
  const reduce = useReducedMotion();
  async function startGoogle() {
    wait(true);
    fail("");
    try {
      const { url } = await api(
        "/auth/sign-in/social",
        {
          provider: "google",
          callbackURL: location.origin + "/welcome",
          errorCallbackURL: location.origin + "/login?google=failed",
          disableRedirect: true,
        },
        false,
      );
      if (!url) throw Error("Google sign-in unavailable");
      location.assign(url);
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <div className="accessBackdrop">
      <main className="accessPage">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="accessFrame"
        >
          <div className="accessArt">
            <span>
              <Recycle size={22} /> ReLoop
            </span>
            <h3>
              {register
                ? "A cleaner Dhaka starts at your door"
                : "Every pickup tells a story"}
            </h3>
            <p>
              {register
                ? "Arrange your first collection and see where each kilo goes"
                : "Check your next collection, review your payments and follow your recycling progress"}
            </p>
            <img
              src="/pickup.svg"
              alt="Doorstep recycling collection in Dhaka"
            />
          </div>
          <div className="accessFields">
            <h2>{register ? "Create your account" : "Welcome back"}</h2>
            <p>
              {register
                ? "Register to request a pickup"
                : "Sign in to your ReLoop account"}
            </p>
            {google && (
              <>
                <button
                  className="googleSign"
                  disabled={pending}
                  onClick={startGoogle}
                >
                  <GoogleMark />
                  {pending ? "Connecting…" : "Continue with Google"}
                </button>
                <div className="accessDivider">or use email</div>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <Form
              submit={register ? "Register" : "Login"}
              action={async (v) => {
                fail("");
                await api(
                  register ? "/register" : "/auth/sign-in/email",
                  v,
                  false,
                );
                location.assign("/welcome");
              }}
            >
              {register && (
                <div className="accessPair">
                  <label>
                    Full name
                    <span>
                      <UserRound />
                      <input
                        autoComplete="name"
                        name="name"
                        placeholder="Your name"
                        pattern={String.raw`.*\S.*`}
                        maxLength={500}
                        required
                      />
                    </span>
                  </label>
                  <label>
                    Phone number
                    <span>
                      <Phone />
                      <input
                        autoComplete="tel"
                        type="tel"
                        name="phone"
                        placeholder="01XXXXXXXXX"
                        pattern={String.raw`(?=(?:\D*\d){7})[+0-9 \(\)\-]{7,20}`}
                        required
                      />
                    </span>
                  </label>
                </div>
              )}
              <label>
                Email address
                <span>
                  <Mail />
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                  />
                </span>
              </label>
              <label>
                Password
                <span>
                  <LockKeyhole />
                  <input
                    name="password"
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    type={show ? "text" : "password"}
                    placeholder={
                      register ? "At least 8 characters" : "Enter your password"
                    }
                    required
                    minLength={8}
                    maxLength={128}
                  />
                  <button
                    className="revealPassword"
                    type="button"
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => reveal(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </span>
              </label>
            </Form>
            <div className="accessSwitch">
              <span>{register ? "Already have an account?" : "New to ReLoop?"}</span>
              <a href={register ? "/login" : "/register"}>
                <span>{register ? "Login" : "Create an account"}</span>
                <ArrowRight size={15} />
              </a>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
