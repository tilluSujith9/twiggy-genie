import { Courier_Prime, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const sans = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-sans" });
const ticket = Courier_Prime({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-ticket" });

export const metadata = { title: "Twiggy Genie", description: "Order food from Twiggy by chatting with Genie." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${ticket.variable}`}>
      <body>{children}</body>
    </html>
  );
}
