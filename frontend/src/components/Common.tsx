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
