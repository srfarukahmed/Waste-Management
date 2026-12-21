import { useState, ReactNode } from "react";
import { api, today } from "../lib";
import { Recycle, MessageCircle, Send, X } from "lucide-react";
export function Brand() {
  return (
    <a className="brand" href="/">
      <Recycle size={32} />
      Loopkind
    </a>
  );
}
export function Field({
  name,
  title = name,
  type = "text",
  value,
  optional = false,
  options,
  min,
  step,
}: {
  name: string;
  title?: string;
  type?: string;
  value?: string | number;
  optional?: boolean;
  options?: [string, string][];
  min?: number;
  step?: number;
}) {
  const props = { name, required: !optional, defaultValue: value ?? "" };
  return (
    <label>
      {title}
      {optional ? " (optional)" : ""}
      {options ? (
        <select {...props}>
          <option value="">Choose…</option>
          {options.map(([id, n]) => (
            <option key={id} value={id}>
              {n}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...props}
          type={type}
          min={type === "date" ? today() : (min ?? 0.01)}
          max={type === "number" ? 100000 : undefined}
          step={step ?? 0.01}
          minLength={type === "password" ? 8 : undefined}
          pattern={type === "tel" ? "[+0-9 \\(\\)\\-]{7,20}" : undefined}
        />
      )}
    </label>
  );
}
export function Upload({
  name,
  title,
  value,
  required = false,
}: {
  name: string;
  title: string;
  value?: string;
  required?: boolean;
}) {
  const [url, set] = useState(value || ""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <label>
      {title} {required ? "" : "(optional)"}
      {url && <img width="80" src={url} alt={title} />}
      <input type="hidden" name={name} value={url} />
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        required={required && !url}
        disabled={busy}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          wait(true);
          fail("");
          const el = e.target;
          try {
            if (
              !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
              file.size > 5000000
            )
              throw Error("Choose a JPG, PNG or WebP up to 5 MB");
            const f = new FormData();
            f.append("image", file);
            set((await api("/upload", f)).url);
          } catch (e) {
            el.value = "";
            fail(String(e));
          } finally {
            wait(false);
          }
        }}
      />
      {busy ? "Uploading…" : error}
    </label>
  );
}
export function Form({
  children,
  submit,
  action,
}: {
  children: ReactNode;
  submit: string;
  action: (v: Record<string, string>) => Promise<void>;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className="panel flowColumn"
      onSubmit={async (e) => {
        e.preventDefault();
        if (e.currentTarget.querySelector("input[type=file]:disabled")) return;
        set(true);
        fail("");
        try {
          await action(
            Object.fromEntries(new FormData(e.currentTarget)) as Record<
              string,
              string
            >,
          );
        } catch (e) {
          fail((e as Error).message);
        } finally {
          set(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>
        {busy ? <span className="loading loading-spinner" /> : submit}
      </button>
    </form>
  );
}
export function Chat() {
  const [open, toggle] = useState(false),
    [messages, set] = useState<{ role: string; text: string }[]>([]),
    [busy, wait] = useState(false),
    [err, fail] = useState("");
  return (
    <div className="chatbox">
      {open && (
        <section className="panel flowColumn">
          <h3>Recycling assistant</h3>
          <div
            className="messages"
            ref={(el) => {
              if (el) el.scrollTop = el.scrollHeight;
            }}
          >
            What would you like to recycle?
            {messages.map((m, i) => (
              <p className={m.role} key={i}>
                {m.text}
              </p>
            ))}
            {busy && <span className="loading loading-dots" />}
            {err && <p role="alert">{err}</p>}
          </div>
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const text = String(new FormData(f).get("text")).trim();
              if (!text || busy) return;
              const next = [...messages, { role: "user", text }];
              set(next);
              f.reset();
              wait(true);
              fail("");
              try {
                set([
                  ...next,
                  {
                    role: "model",
                    text: (
                      await api(
                        "/assistant",
                        { messages: next.slice(-9) },
                        false,
                      )
                    ).text,
                  },
                ]);
              } catch (e) {
                fail(String(e));
              } finally {
                wait(false);
              }
            }}
          >
            <input name="text" aria-label="Message" maxLength={800} required />
            <button disabled={busy} aria-label="Send">
              <Send size={18} />
            </button>
          </form>
        </section>
      )}
      <button
        aria-label="Toggle recycling assistant"
        onClick={() => toggle(!open)}
      >
        {open ? <X /> : <MessageCircle />}
      </button>
    </div>
  );
}
