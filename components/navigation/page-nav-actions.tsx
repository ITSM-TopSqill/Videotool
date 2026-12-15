"use client";

import Link from "next/link";

export function PageNavActions({ className = "", homeLabel = "Home" }: { className?: string; homeLabel?: string }) {
  return (
    <div className={`page-nav-actions ${className}`}>
      <button type="button" className="page-nav-back" onClick={() => window.history.back()} aria-label="Go back to the previous page">← <span>Back</span></button>
      <Link href="/" className="page-nav-home">⌂ <span>{homeLabel}</span></Link>
    </div>
  );
}
