import "./style.css";

import "./workspace.css";
import "./design.css";
import "./refinements.css";
import "./access.css";

export const metadata = {
  title: "LoopKind • Collection & recycling",
  description: "Book a pickup and follow your materials through recycling.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const t=localStorage.getItem("loopkind:theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark"}catch{}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
