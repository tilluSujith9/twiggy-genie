import { Courier_Prime, Mukta, Rakkas, Instrument_Serif } from "next/font/google";
import "./globals.css";

const sans = Mukta({ subsets: ["latin", "devanagari"], weight: ["400", "500", "700"], variable: "--font-sans" });
const display = Rakkas({ subsets: ["latin"], weight: "400", variable: "--font-display" });
const night = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-night" });
const ticket = Courier_Prime({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-ticket" });

export const metadata = { title: "Twiggy Genie", description: "Order food from Twiggy by chatting with Genie." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${night.variable} ${ticket.variable}`}>
      <body>{children}</body>
    </html>
  );
}
