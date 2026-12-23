import { ThemeProvider, ToastProvider } from "@zenzoo/ui-web";
import type { Metadata } from "next";
import { JetBrains_Mono, Manrope } from "next/font/google";
import type { ReactNode } from "react";
import { ThemedBody } from "./ThemedBody";
import "./app-shell.css";
import "./scrollbars.css";

const sans = Manrope({ subsets: ["latin"], variable: "--font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "ZenZoo Admin",
  description: "ZenZoo admin console",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <ThemeProvider>
          <ToastProvider>
            <ThemedBody>{children}</ThemedBody>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
