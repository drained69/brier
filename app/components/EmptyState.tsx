import Link from "next/link";

/** Shown while a thesis/arena loads, or when it doesn't exist (yet). */
export function EmptyState({ loading, what, id }: { loading: boolean; what: "thesis" | "arena"; id: string }) {
  return (
    <section className="empty">
      <span className="kicker">{what} #{id}</span>
      {loading ? (
        <>
          <h2>Reading Solana…</h2>
          <div className="skeleton" />
          <div className="skeleton short" />
        </>
      ) : (
        <>
          <h2>No {what} #{id} on-chain yet.</h2>
          <p className="muted">
            It may not have been created, or this network isn't set up yet. Every {what} lives in its own program account, so the link
            works as soon as it exists.
          </p>
          <div className="cta">
            <Link className="btn" href="/#new">Write a thesis</Link>
            <Link className="btn ghost" href="/">Back to Brier</Link>
          </div>
        </>
      )}
    </section>
  );
}
