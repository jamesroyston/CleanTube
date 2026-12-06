import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ShortsPlayer } from "@/components/ShortsPlayer";
import { isValidYoutubeChannelId, isValidYoutubeVideoId } from "@/lib/youtubeUrl";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; channel?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Shorts — CleanTube" };
}

export default async function ShortsPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  if (!isValidYoutubeVideoId(id)) notFound();

  const { from, channel } = await searchParams;
  const channelId =
    channel && isValidYoutubeChannelId(channel) ? channel : undefined;

  return (
    <ShortsPlayer
      videoId={id}
      fromForYou={from === "foryou"}
      channelId={channelId}
    />
  );
}
