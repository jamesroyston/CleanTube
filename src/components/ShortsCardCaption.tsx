"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

type ShortsCardCaptionProps = {
  text: string;
};

/** One title on the thumbnail. A placeholder or a second copy is not shown. */
export function ShortsCardCaption({ text }: ShortsCardCaptionProps) {
  const label = text.trim();
  if (!label || label.toLowerCase() === "short") return null;

  return (
    <Box
      sx={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        px: 1.25,
        pt: 3,
        pb: 1,
        background:
          "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.78) 70%)",
        pointerEvents: "none",
      }}
    >
      <Typography
        variant="body2"
        sx={{
          color: "#fff",
          fontWeight: 700,
          lineHeight: 1.3,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}
