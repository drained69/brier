"use client";
import dynamic from "next/dynamic";
// The modal button touches `window`, so render it client-only.
export const WalletButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false },
);
