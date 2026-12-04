import { Suspense } from "react";

import { AppShell } from "@/components/AppShell";
import { ResumeLastVideoToast } from "@/components/ResumeLastVideoToast";
import { SearchScrollRestore } from "@/components/SearchScrollRestore";
import { WatchLandscapeViewportFit } from "@/components/WatchLandscapeViewportFit";

export default function BrowseLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <ResumeLastVideoToast />
        <WatchLandscapeViewportFit />
        <SearchScrollRestore />
      </Suspense>
      {children}
    </AppShell>
  );
}
