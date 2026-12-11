"use client";
import { Buffer } from "buffer";
import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";

if (typeof window !== "undefined") (window as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer;

export function Providers({ children }: { children: ReactNode }) {
  const endpoint = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
  // Websockets (transaction confirmations) can go to a different node: some RPC plans
  // serve HTTP only, so default subscriptions to the public devnet endpoint.
  const config = useMemo(
    () => ({ commitment: "confirmed" as const, wsEndpoint: process.env.NEXT_PUBLIC_WS_URL ?? "wss://api.devnet.solana.com" }),
    [],
  );
  // Wallet Standard wallets (Phantom, Solflare, Backpack...) are detected automatically.
  const wallets = useMemo(() => [], []);
  return (
    <ConnectionProvider endpoint={endpoint} config={config}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
