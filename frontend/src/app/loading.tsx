import { Recycle } from "lucide-react";
export default function Loading() {
  return (
    <main className="brandLoader" role="status">
      <Recycle size={48} aria-hidden="true" />
      <strong>ReLoop</strong>
      <span>Loading…</span>
    </main>
  );
}
