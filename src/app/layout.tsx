//
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import ServiceWorkers from "@/components/ServiceWorkers";
import Shield from "./Shield";
import { WSProvider } from "./provider/WSProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
export const metadata: Metadata = {
  title: "WhoAsked",
  description: "WhoAsked",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "WhoAsked",
  },
};
export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="bg-ob-base-100">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-ob-base-100 text-ob-base-300`}
      >
        <ServiceWorkers />
        <Shield>
          <WSProvider>
            <div className="flex h-dvh overflow-hidden bg-ob-base-100">
              {children}
            </div>
          </WSProvider>
        </Shield>
      </body>
    </html>
  );
}
