import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { RootLayoutDynamic } from "@/app/RootLayoutDynamic";
import { IosPwaTopBlurFix } from "@/components/IosPwaTopBlurFix";
import { DismissBootSplash } from "@/components/DismissBootSplash";
import { RootLayoutFallback } from "@/app/RootLayoutFallback";
import {
  COMPACT_LAYOUT_BOOTSTRAP_SCRIPT,
} from "@/lib/compactLayoutBootstrap";
import { getThemeMetaColors } from "@/theme/tokens";
import "./globals.css";

export const metadata: Metadata = {
  title: "CleanTube",
  description: "Search and watch YouTube videos with a clean, lightweight player",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "CleanTube",
    statusBarStyle: "black-translucent",
  },
  /** ICO + PNG first so Safari (poor SVG favicon support) picks a raster icon. */
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
    ],
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

const lightMeta = getThemeMetaColors("light");
const darkMeta = getThemeMetaColors("dark");

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  /** iOS: shrink layout when keyboard opens (search overlay, auth). */
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: darkMeta.themeColor },
    { media: "(prefers-color-scheme: light)", color: lightMeta.themeColor },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: COMPACT_LAYOUT_BOOTSTRAP_SCRIPT }}
        />
      </head>
      <body style={{ margin: 0 }}>
        <div id="ct-boot" role="status" aria-label="Loading CleanTube">
          <svg className="ct-boot-mark" viewBox="0 0 64 64" aria-hidden="true">
            <path
              className="ct-wave"
              d="M 6 42 C 14 36, 22 48, 30 42 S 46 36, 54 42"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              className="ct-wave-delay"
              d="M 8 48 C 16 44, 24 52, 32 48 S 48 44, 56 48"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M 24 14 L 24 38 L 42 26 Z"
              fill="currentColor"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
          <div className="ct-boot-word">CleanTube</div>
          <div className="ct-boot-track" aria-hidden="true">
            <div className="ct-boot-bar" />
          </div>
        </div>
        <DismissBootSplash />
        <div className="ct-remove-blur" aria-hidden="true" />
        <header className="ct-ios-status-header" aria-hidden="true" />
        <IosPwaTopBlurFix />
        <Suspense fallback={<RootLayoutFallback>{children}</RootLayoutFallback>}>
          <RootLayoutDynamic>{children}</RootLayoutDynamic>
        </Suspense>
      </body>
    </html>
  );
}
