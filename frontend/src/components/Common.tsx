import { useState, ReactNode } from "react";
import { api, today } from "../lib";
import { ChevronDown, Recycle, MessageCircle, Send, X } from "lucide-react";
export function Brand() {
  return (
    <a className="brand" href="/">
      <Recycle size={32} />
      LoopKind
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
          step={type === "number" ? (step ?? 0.01) : undefined}
          maxLength={
            type === "text"
              ? optional
                ? 1000
                : 500
              : type === "tel"
                ? 20
                : undefined
          }
          minLength={type === "password" ? 8 : undefined}
          pattern={
            type === "tel"
              ? String.raw`(?=(?:\D*\d){7})[+0-9 \(\)\-]{7,20}`
              : type === "text" && !optional
                ? ".*\\S.*"
                : undefined
          }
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
        if (busy) return;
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
        {busy ? (
          <Recycle className="busyMark" aria-label="Loading" size={20} />
        ) : (
          submit
        )}
      </button>
    </form>
  );
}
export function Chat() {
  const [open, toggle] = useState(false),
    [optionsOpen, setOptionsOpen] = useState(false),
    [messages, set] = useState<{ role: string; text: string }[]>([]),
    [busy, wait] = useState(false),
    [err, fail] = useState(""),
    [mode, setMode] = useState(""),
    [gemini, enableAI] = useState(false),
    [draft, write] = useState(""),
    [bn, lang] = useState(false);
  const prompts = bn
    ? ["কাগজের দাম কত?", "কোন এলাকায় আসেন?", "পিকআপ বুকিং", "প্লাস্টিক বোতল"]
    : [
        "Pickup areas",
        "Paper price per kg",
        "Book a pickup",
        "How to sort plastic",
      ];
  async function send(text: string) {
    if (!text.trim() || busy) return;
    const next = [...messages, { role: "user", text: text.trim() }];
    set(next);
    write("");
    wait(true);
    fail("");
    try {
      const output = await api(
        "/assistant",
        { messages: next.slice(-9), geminiOptIn: gemini },
        false,
      );
      setMode(output.mode);
      set([...next, { role: "model", text: output.text }]);
    } catch {
      fail(
        bn
          ? "সংযোগ হয়নি। আবার চেষ্টা করুন।"
          : "Couldn’t connect. Please try again.",
      );
      write(text);
      set(messages);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="chatbox">
      {open && (
        <section className="assistantWindow" aria-label="Recycling assistant">
          <div className="botHead">
            <div className="botLogo">
              <Recycle />
            </div>
            <div>
              <strong>LoopKind Guide</strong>
              <div>
                {mode === "gemini"
                  ? "Gemini AI"
                  : gemini && mode === "guide"
                    ? bn
                      ? "স্থানীয় গাইড"
                      : "Local guide"
                    : bn
                      ? "ঢাকা · রিসাইক্লিং সহায়তা"
                      : "Dhaka · Recycling help"}
              </div>
            </div>
            <button onClick={() => lang(!bn)}>{bn ? "EN" : "বাংলা"}</button>
            <button aria-label="Close chat" onClick={() => toggle(false)}>
              <X size={19} />
            </button>
          </div>
          <div
            className="messages"
            aria-live="polite"
            ref={(el) => {
              if (el) el.scrollTop = el.scrollHeight;
            }}
          >
            <p className="model">
              {bn
                ? "কী রিসাইকেল করতে চান? বর্জ্যের নাম বা ওজন লিখুন।"
                : "What are you clearing out? Ask about a material, a pickup area or an estimate such as 4 kg of paper."}
            </p>
            {messages.map((m, i) => (
              <p className={m.role} key={i}>
                {m.text}
              </p>
            ))}
            {busy && <span className="loading loading-dots" />}
            {err && <p role="alert">{err}</p>}
          </div>
          <button
            type="button"
            className="chatOptionsToggle"
            aria-expanded={optionsOpen}
            aria-controls="chat-options"
            onClick={() => setOptionsOpen(!optionsOpen)}
          >
            {bn ? "Gemini ও দ্রুত প্রশ্ন" : "Gemini & quick questions"}
            {gemini && <span>{bn ? "চালু" : "On"}</span>}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          <div id="chat-options" hidden={!optionsOpen}>
            <label className="geminiConsent">
              <input
                type="checkbox"
                checked={gemini}
                disabled={busy}
                onChange={(e) => {
                  enableAI(e.target.checked);
                  setMode("");
                  set([]);
                  write("");
                  fail("");
                }}
              />
              <span>
                {bn
                  ? "আমি ১৮+। নতুন চ্যাটে Gemini চাই। Google চ্যাট পর্যালোচনা ও প্রশিক্ষণে ব্যবহার করতে পারে। ব্যক্তিগত তথ্য দেবেন না।"
                  : "I’m 18+ and want Gemini for a new chat. Google may review chats and use them for training. Don’t share personal data."}
              </span>
            </label>
            <div className="suggestions">
              {prompts.map((p) => (
                <button key={p} disabled={busy} onClick={() => send(p)}>
                  {p}
                </button>
              ))}
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <input
              name="text"
              placeholder={bn ? "প্রশ্ন লিখুন…" : "Ask about recycling…"}
              aria-label="Message"
              maxLength={800}
              value={draft}
              onChange={(e) => write(e.target.value)}
              required
            />
            <button disabled={busy || !draft.trim()} aria-label="Send">
              <Send size={18} />
            </button>
          </form>
          <div className="botFooter">
            <a href="/dashboard/request-pickup">
              {bn ? "পিকআপ বুক করুন" : "Request pickup"} →
            </a>
            <button
              disabled={busy}
              onClick={() => {
                set([]);
                fail("");
                write("");
                setMode("");
              }}
            >
              {bn ? "মুছুন" : "Clear chat"}
            </button>
          </div>
        </section>
      )}
      {!open && (
        <button
          aria-label="Toggle recycling assistant"
          onClick={() => toggle(true)}
        >
          <MessageCircle />
          <span>Ask LoopKind</span>
        </button>
      )}
    </div>
  );
}
