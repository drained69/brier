import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { Providers } from "./providers";
import { WalletButton } from "@/components/WalletButton";

export const metadata: Metadata = {
  title: "Thesis Desk",
  description: "Evidence-backed AI paper portfolios. CoinGecko risk checks and decisions committed on Solana before outcomes are known.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <header className="nav">
            <Link href="/" className="brand">
              <span className="brand-mark">◧</span> Thesis Desk
            </Link>
            <nav>
              <Link href="/#new">New thesis</Link>
              <Link href="/#arenas">Arenas</Link>
              <Link href="/#board">Board</Link>
              <Link href="/#desks">AI desks</Link>
              <Link href="/#how">How it works</Link>
              <Link href="/evidence-lab">Evidence lab</Link>
            </nav>
            <WalletButton />
          </header>
          <main>{children}</main>
          <footer className="foot">
            Devnet demo. Paper perp books marked to Pyth oracles; prediction markets on Predict pm-AMM. Not investment advice.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
