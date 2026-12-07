"use client";
import { CLUSTER, useSlot } from "@/lib/desk";

/** Live chain heartbeat for the header. */
export function ChainPulse() {
  const { slot, ok } = useSlot(2_000);
  return (
    <span className={`pulse ${ok && slot ? "" : "down"}`} title={ok ? "Reading Solana in real time" : "RPC unreachable, retrying"}>
      <i aria-hidden />
      {CLUSTER}
      <span className="pulse-slot">{slot ? `slot ${slot.toLocaleString("en-US")}` : ok ? "connecting…" : "reconnecting…"}</span>
    </span>
  );
}
