"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS: { href: string; label: string; hint: string; external?: boolean }[] = [
  { href: "/#how", label: "How it works", hint: "sentence → settled market" },
  { href: "/#markets", label: "Markets", hint: "live Pyth prices" },
  { href: "/#arenas", label: "Model arenas", hint: "AI vs AI" },
  { href: "/#board", label: "Board", hint: "every thesis" },
  { href: "/#desks", label: "AI desks", hint: "Brier scores" },
  { href: "/evidence-lab", label: "Risk lab", hint: "try the policy" },
  { href: "https://github.com/drained69/brier", label: "GitHub", hint: "read the code", external: true },
];

/** Hamburger + full-height sheet for phones and small tablets. */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const path = usePathname();

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={`menu-btn ${open ? "open" : ""}`}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-sheet"
        onClick={() => setOpen((o) => !o)}
      >
        <span />
        <span />
      </button>
      <div id="mobile-sheet" className={`sheet ${open ? "open" : ""}`} aria-hidden={!open} onClick={() => setOpen(false)}>
        <nav className="sheet-inner" aria-label="Mobile" onClick={(e) => e.stopPropagation()}>
          {LINKS.map((l, i) => {
            const body = (
              <>
                <span className="sheet-num">0{i + 1}</span>
                <span className="sheet-label">{l.label}</span>
                <span className="sheet-hint">{l.hint}</span>
              </>
            );
            return l.external ? (
              <a key={l.href} href={l.href} target="_blank" rel="noreferrer" style={{ ["--i" as string]: i }} tabIndex={open ? 0 : -1}>
                {body}
              </a>
            ) : (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} style={{ ["--i" as string]: i }} tabIndex={open ? 0 : -1}>
                {body}
              </Link>
            );
          })}
          <Link href="/#new" className="btn sheet-cta" onClick={() => setOpen(false)} tabIndex={open ? 0 : -1}>
            Write a thesis →
          </Link>
        </nav>
      </div>
    </>
  );
}
