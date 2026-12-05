import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { RootLayoutDynamic } from "@/app/RootLayoutDynamic";
import { IosPwaTopBlurFix } from "@/components/IosPwaTopBlurFix";
import { BootSplash } from "@/components/BootSplash";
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
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem("cleantube-theme")||"dark";var t=m;if(m==="system"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}if(t!=="light"&&t!=="dark")t="dark";var root=document.documentElement;root.setAttribute("data-theme",t);var bg=t==="light"?"#F2F2F7":"#141416";root.style.backgroundColor=bg;root.style.setProperty("--ct-boot-bg",bg);root.style.setProperty("--ct-boot-fg",t==="light"?"#1C1C1E":"#E8E8EA");}catch(e){}})();`,
          }}
        />
      </head>
      <body style={{ margin: 0 }}>
        <BootSplash />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){function clearBoot(){var el=document.getElementById("ct-boot");if(!el)return;if(!document.querySelector("main, [data-boot-ready]"))return;el.style.animation="none";var owned=Object.getOwnPropertyNames(el).some(function(k){return k.toLowerCase().indexOf("react")!==-1;});if(owned){el.style.display="none";return;}el.remove();}clearBoot();var n=0;var timer=setInterval(function(){clearBoot();n++;if(n>50||!document.getElementById("ct-boot"))clearInterval(timer);},100);})();`,
          }}
        />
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
