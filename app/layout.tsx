import type { Metadata, Viewport } from "next";
import { PwaBootstrap } from "@/components/PwaBootstrap";
import "./globals.css";

export const metadata: Metadata = {
  title: "听到了咩",
  description: "把口头交代、语音和截图整理成可执行任务。",
  applicationName: "听到了咩",
  icons: {
    icon: [
      { url: "/sheep/favicon.ico?v=20261214-wool", sizes: "any" },
      { url: "/sheep/favicon.png?v=20261214-wool", sizes: "64x64", type: "image/png" },
      { url: "/sheep/favicon-16x16.png?v=20261214-wool", sizes: "16x16", type: "image/png" },
      { url: "/sheep/favicon-32x32.png?v=20261214-wool", sizes: "32x32", type: "image/png" },
      { url: "/sheep/icons/icon-192.png?v=20261214-wool", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/sheep/favicon.ico?v=20261214-wool",
    apple: "/sheep/apple-touch-icon.png?v=20261214-wool",
  },
  manifest: "/sheep/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "听到了咩",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fbfbfa",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        {children}
        <PwaBootstrap />
      </body>
    </html>
  );
}
