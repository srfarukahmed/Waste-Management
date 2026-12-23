import "./style.css";
import "./workspace.css";

export const metadata = {
  title: "LoopKind • Collection & recycling",
  description: "Book a pickup and follow your materials through recycling.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
