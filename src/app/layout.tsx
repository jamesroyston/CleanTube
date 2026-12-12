import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { RootLayoutDynamic } from "@/app/RootLayoutDynamic";
import { RootLayoutFallback } from "@/app/RootLayoutFallback";
import { DismissFirstPaint } from "@/components/DismissFirstPaint";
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
            __html: `(function(){try{var m=localStorage.getItem("cleantube-theme")||"system";var t=m;if(m==="system"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}if(t!=="light"&&t!=="dark")t="dark";var root=document.documentElement;root.setAttribute("data-theme",t);root.style.backgroundColor=t==="light"?"#F2F2F7":"#141416";if(location.pathname==="/"&&!/(?:^|[?&])q=/.test(location.search))root.setAttribute("data-home-boot","1");}catch(e){}})();`,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `
#ct-first-paint{display:none;position:fixed;inset:0;z-index:20;box-sizing:border-box;padding:calc(var(--ct-safe-top, env(safe-area-inset-top, 0px)) + 12px) 16px calc(var(--ct-safe-bottom, env(safe-area-inset-bottom, 0px)) + 88px);background:#141416;color:#f2f2f4;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
html[data-theme="light"] #ct-first-paint{background:#F2F2F7;color:#1c1c1e}
html[data-home-boot="1"][data-mobile-experience="1"] #ct-first-paint,html[data-home-boot="1"][data-app-shell="1"] #ct-first-paint{display:block}
#ct-first-paint .ct-fp-brand{font-size:1rem;font-weight:600;letter-spacing:-0.02em;margin:0 0 28px}
#ct-first-paint h1{font-size:2rem;font-weight:700;letter-spacing:-0.02em;margin:0 0 28px}
#ct-first-paint .ct-fp-label,#ct-first-paint .ct-fp-thumb,#ct-first-paint .ct-fp-line{background:rgba(255,255,255,.12)}
html[data-theme="light"] #ct-first-paint .ct-fp-label,html[data-theme="light"] #ct-first-paint .ct-fp-thumb,html[data-theme="light"] #ct-first-paint .ct-fp-line{background:rgba(0,0,0,.08)}
#ct-first-paint .ct-fp-label{width:168px;height:22px;border-radius:6px;margin:0 0 12px}
#ct-first-paint .ct-fp-cards{display:flex;gap:12px;overflow:hidden;margin:0 0 28px}
#ct-first-paint .ct-fp-card{flex:0 0 168px}
#ct-first-paint .ct-fp-thumb{aspect-ratio:16/9;border-radius:12px}
#ct-first-paint .ct-fp-line{height:12px;border-radius:6px;margin-top:8px}
#ct-first-paint .ct-fp-line.short{width:72%}
#ct-first-paint .ct-fp-nav{position:fixed;left:0;right:0;bottom:max(8px, calc(env(safe-area-inset-bottom, 0px) - 16px));display:flex;justify-content:center;pointer-events:none}
#ct-first-paint .ct-fp-pill{display:flex;gap:28px;padding:16px 28px;border-radius:999px;background:rgba(44,44,46,.94)}
html[data-theme="light"] #ct-first-paint .ct-fp-pill{background:rgba(247,247,248,.92)}
#ct-first-paint .ct-fp-dot{width:22px;height:22px;border-radius:6px;background:rgba(255,255,255,.28)}
html[data-theme="light"] #ct-first-paint .ct-fp-dot{background:rgba(0,0,0,.16)}
`,
          }}
        />
      </head>
      <body style={{ margin: 0 }}>
        <div id="ct-first-paint">
          <p className="ct-fp-brand">CleanTube</p>
          <h1>For You</h1>
          {["a", "b", "c"].map((row) => (
            <div key={row}>
              <div className="ct-fp-label" />
              <div className="ct-fp-cards">
                {["1", "2", "3"].map((card) => (
                  <div className="ct-fp-card" key={card}>
                    <div className="ct-fp-thumb" />
                    <div className="ct-fp-line" />
                    <div className="ct-fp-line short" />
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div className="ct-fp-nav" aria-hidden="true">
            <div className="ct-fp-pill">
              <div className="ct-fp-dot" />
              <div className="ct-fp-dot" />
              <div className="ct-fp-dot" />
            </div>
          </div>
        </div>
        <Suspense
          fallback={
            <RootLayoutFallback>
              <DismissFirstPaint />
              {children}
            </RootLayoutFallback>
          }
        >
          <RootLayoutDynamic>
            <DismissFirstPaint />
            {children}
          </RootLayoutDynamic>
        </Suspense>
      </body>
    </html>
  );
}
