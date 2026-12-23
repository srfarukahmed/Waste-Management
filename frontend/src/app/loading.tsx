import { Recycle } from "lucide-react";
export default function Loading() {
  return (
    <main className="brandLoader" role="status">
      <Recycle size={48} aria-hidden="true" />
      <strong>LoopKind</strong>
      <span>Loading…</span>
    </main>
  );
}
