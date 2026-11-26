import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DrVeda — Care begins with nature",
  description: "Explore the DrVeda self-care collection.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
