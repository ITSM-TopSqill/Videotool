import type { ReactNode } from "react";
import { PageNavActions } from "@/components/navigation/page-nav-actions";

export function AccountShell({
  children,
  eyebrow = "Universal AI Studio",
}: {
  children: ReactNode;
  eyebrow?: string;
}) {
  return (
    <main className="oa-auth">
      <section className="oa-auth-card">
        <PageNavActions className="oa-account-nav" />
        <p style={{ margin: "1.15rem 0 0", fontSize: "0.65rem", letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--oa-faint)", fontWeight: 700 }}>
          {eyebrow}
        </p>
        {children}
      </section>
    </main>
  );
}
