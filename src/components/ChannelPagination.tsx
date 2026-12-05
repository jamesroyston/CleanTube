"use client";

import Pagination from "@mui/material/Pagination";
import PaginationItem from "@mui/material/PaginationItem";
import Link from "next/link";

type ChannelPaginationProps = {
  channelId: string;
  currentPage: number;
  hasNextPage: boolean;
  totalPages?: number;
  disabled?: boolean;
  tab?: "videos" | "shorts";
};

function channelHref(
  id: string,
  page?: number,
  tab?: "videos" | "shorts",
): string {
  const qs = new URLSearchParams();
  if (tab === "shorts") qs.set("tab", "shorts");
  if (page && page > 1) qs.set("page", String(page));
  const query = qs.toString();
  return `/channel/${encodeURIComponent(id)}${query ? `?${query}` : ""}`;
}

export function ChannelPagination({
  channelId,
  currentPage,
  hasNextPage,
  totalPages,
  disabled = false,
  tab = "videos",
}: ChannelPaginationProps) {
  const count = totalPages ?? (hasNextPage ? currentPage + 1 : currentPage);
  if (count <= 1) return null;

  return (
    <Pagination
      boundaryCount={1}
      color="primary"
      count={count}
      page={currentPage}
      renderItem={(item) => (
        <PaginationItem
          component={disabled ? "div" : Link}
          href={disabled ? undefined : channelHref(channelId, item.page ?? 1, tab)}
          tabIndex={disabled ? -1 : undefined}
          aria-disabled={disabled || undefined}
          sx={disabled ? { pointerEvents: "none", opacity: 0.5 } : undefined}
          {...item}
        />
      )}
      shape="rounded"
      siblingCount={1}
    />
  );
}
