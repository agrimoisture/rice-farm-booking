import type { Metadata, Viewport } from "next";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "稻田農務預約",
  description: "台灣稻作代耕的插秧、機器水鴨、灑藥與收割預約。資料存在你自己的 Google 雲端硬碟。",
  applicationName: "稻田農務預約",
  manifest: `${base}/manifest.webmanifest`,
  appleWebApp: {
    capable: true,
    title: "稻田農務",
    statusBarStyle: "default",
  },
  icons: {
    icon: `${base}/icon-192.png`,
    apple: `${base}/icon-192.png`,
  },
};

export const viewport: Viewport = {
  themeColor: "#1e4634",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant">
      <body className="antialiased">{children}</body>
    </html>
  );
}
