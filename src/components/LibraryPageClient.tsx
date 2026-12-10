"use client";

import Container from "@mui/material/Container";

import { LibraryHubMobile } from "@/components/LibraryHubMobile";
import { PullToRefresh } from "@/components/PullToRefresh";
import { useCloudLibrary } from "@/context/CloudLibraryContext";

/**
 * Same library on phone and desktop. Subscriptions live on their own tab
 * (and in the desktop sidebar), so this page does not list channels again.
 */
export function LibraryPageClient() {
  const { canPersistLibrary, refreshLibrary } = useCloudLibrary();

  return (
    <PullToRefresh disabled={!canPersistLibrary} onRefresh={refreshLibrary}>
      <Container maxWidth="sm" sx={{ pt: 2, px: { xs: 2, sm: 3 } }}>
        <LibraryHubMobile />
      </Container>
    </PullToRefresh>
  );
}
