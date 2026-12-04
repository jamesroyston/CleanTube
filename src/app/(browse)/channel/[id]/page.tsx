import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ChannelPageClient, ChannelPageSkeleton } from "./ChannelPageClient";
import { decodeRouteToken } from "@/lib/decodeRouteToken";
import { getChannelDetailsCached } from "@/lib/youtubeChannelResolveCache";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sort?: string; page?: string; grid?: string; tab?: string }>;
};

function canonicalChannelPath(
  rawId: string,
  pageRaw?: string,
  tabRaw?: string,
): string {
  const qs = new URLSearchParams();
  if (tabRaw === "shorts") qs.set("tab", "shorts");
  if (pageRaw && pageRaw !== "1") qs.set("page", pageRaw);
  const query = qs.toString();
  return `/channel/${rawId}${query ? `?${query}` : ""}`;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id: rawId } = await params;
  const id = decodeRouteToken(rawId);
  const channel = await getChannelDetailsCached(id);

  return {
    title: channel?.title
      ? `${channel.title} — CleanTube`
      : "Channel — CleanTube",
    description: channel?.description?.slice(0, 160),
  };
}

async function ChannelPageContent({ params, searchParams }: PageProps) {
  const { id: rawId } = await params;
  const { sort: sortRaw, page: pageRaw, grid: gridRaw, tab: tabRaw } =
    await searchParams;
  const id = decodeRouteToken(rawId);
  const tab = tabRaw === "shorts" ? "shorts" : undefined;

  if (sortRaw === "popular" || gridRaw?.trim()) {
    redirect(canonicalChannelPath(rawId, pageRaw, tab));
  }

  return <ChannelPageClient channelId={id} pageRaw={pageRaw} tab={tab} />;
}

/**
 * Shell renders immediately; grid loads client-side via SWR + `/api/channel` (For You pattern).
 */
export default function ChannelPage(props: PageProps) {
  return (
    <Suspense fallback={<ChannelPageSkeleton />}>
      <ChannelPageContent {...props} />
    </Suspense>
  );
}
