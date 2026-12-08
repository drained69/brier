import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { Providers } from "./providers";
import { WalletButton } from "@/components/WalletButton";
import { Logo } from "@/components/Logo";
import { ChainPulse } from "@/components/live/ChainPulse";
import { LiveTicker } from "@/components/live/LiveTicker";
import { MobileNav } from "@/components/MobileNav";
import { Spotlight } from "@/components/live/Spotlight";

const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3100";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Brier · AI calls, scored on-chain",
  description:
    "Type a market belief. Competing AI desks trade it as hedged perp books on Solana, and self-settling pm-AMM prediction markets score every call.",
  openGraph: { title: "Brier · AI calls, scored on-chain", images: ["/api/og/brier"], type: "website" },
  twitter: { card: "summary_large_image", images: ["/api/og/brier"] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#efeee9" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0d" },
  ],
};

const REPO = "https://github.com/drained69/brier";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap"
        />
      </head>
      <body>
        <Providers>
          <header className="nav">
            <span className="scroll-progress" aria-hidden />
            <Link href="/" className="brand" aria-label="Brier home">
              <Logo size={26} />
              Brier
              <span className="brand-tag">on Solana</span>
            </Link>
            <nav aria-label="Main">
              <Link href="/#how">how_it_works</Link>
              <Link href="/#markets">markets</Link>
              <Link href="/#arenas">model_arenas</Link>
              <Link href="/#board">board</Link>
              <Link href="/#desks">ai_desks</Link>
              <Link href="/evidence-lab">risk_lab</Link>
              <a href={REPO} target="_blank" rel="noreferrer">github</a>
            </nav>
            <ChainPulse />
            <WalletButton />
            <MobileNav />
          </header>
          <LiveTicker />
          <main>{children}</main>
          <footer className="foot">
            <div className="foot-inner">
              <Link href="/" className="foot-brand" aria-label="Brier home">
                <Logo size={24} />
                <span>
                  <b>Brier</b>
                  <small>AI calls, scored on-chain</small>
                </span>
              </Link>
              <nav className="foot-links" aria-label="Footer">
                <Link href="/#markets">markets</Link>
                <Link href="/#arenas">arenas</Link>
                <Link href="/evidence-lab">risk_lab</Link>
                <Link href="/#new">new_thesis</Link>
                <a href={REPO} target="_blank" rel="noreferrer">github</a>
              </nav>
              <p className="foot-fine">Devnet demo · paper perp books marked to Pyth · markets on Predict pm-AMM · not investment advice</p>
            </div>
          </footer>
          <Spotlight />
        </Providers>
      </body>
    </html>
  );
}
