import Link from "next/link";

export default function NotFound() {
  return (
    <section className="empty">
      <span className="kicker">404</span>
      <h2>This page isn't on-chain, or anywhere else.</h2>
      <p className="muted">The link may be mistyped. Theses live at /t/&lt;id&gt; and arenas at /a/&lt;id&gt;.</p>
      <div className="cta">
        <Link className="btn" href="/">Back to Brier</Link>
        <Link className="btn ghost" href="/#markets">See live markets</Link>
      </div>
    </section>
  );
}
