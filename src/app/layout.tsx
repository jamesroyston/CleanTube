import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { RootLayoutDynamic } from "@/app/RootLayoutDynamic";
import { RootLayoutFallback } from "@/app/RootLayoutFallback";
import { FirstPaintLogo } from "@/components/FirstPaintLogo";
import {
  COMPACT_LAYOUT_BOOTSTRAP_SCRIPT,
} from "@/lib/compactLayoutBootstrap";
import startupScreens from "@/lib/appleStartupScreens.json";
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
    /**
     * iOS shows this instead of a blank launch screen, and only if the pixel
     * size matches the phone. It is not the in-page loader.
     */
    startupImage: startupScreens.flatMap((screen) => [
      {
        url: `/splash/dark-${screen.width}x${screen.height}.png`,
        media: `${screen.media} and (prefers-color-scheme: dark)`,
      },
      {
        url: `/splash/light-${screen.width}x${screen.height}.png`,
        media: `${screen.media} and (prefers-color-scheme: light)`,
      },
    ]),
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
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem("cleantube-theme")||"system";var t=m;if(m==="system"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}if(t!=="light"&&t!=="dark")t="dark";var root=document.documentElement;root.setAttribute("data-theme",t);root.style.backgroundColor=t==="light"?"#F2F2F7":"#141416";}catch(e){}})();`,
          }}
        />
      </head>
      <body style={{ margin: 0 }}>
        <FirstPaintLogo />
        <Suspense fallback={<RootLayoutFallback>{children}</RootLayoutFallback>}>
          <RootLayoutDynamic>{children}</RootLayoutDynamic>
        </Suspense>
      </body>
    </html>
  );
}
