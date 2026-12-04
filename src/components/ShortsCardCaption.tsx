"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

type ShortsCardCaptionProps = {
  text: string;
};

/**
 * One-line title that loops across the bottom of a shorts thumbnail.
 * The text is duplicated so the loop has no gap.
 */
export function ShortsCardCaption({ text }: ShortsCardCaptionProps) {
  const label = text.trim() || "Short";

  return (
    <Box
      sx={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        px: 1,
        pt: 3,
        pb: 1,
        background:
          "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.78) 70%)",
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <Box
        sx={{
          display: "flex",
          width: "max-content",
          "@keyframes shorts-card-caption": {
            from: { transform: "translateX(0)" },
            to: { transform: "translateX(-50%)" },
          },
          animation: "shorts-card-caption 10s linear infinite",
          "@media (prefers-reduced-motion: reduce)": {
            animation: "none",
            width: "100%",
          },
        }}
      >
        <Typography
          variant="body2"
          component="span"
          sx={{
            px: 1.5,
            color: "common.white",
            fontWeight: 700,
            whiteSpace: "nowrap",
            lineHeight: 1.3,
          }}
        >
          {label}
        </Typography>
        <Typography
          variant="body2"
          component="span"
          aria-hidden
          sx={{
            px: 1.5,
            color: "common.white",
            fontWeight: 700,
            whiteSpace: "nowrap",
            lineHeight: 1.3,
            "@media (prefers-reduced-motion: reduce)": { display: "none" },
          }}
        >
          {label}
        </Typography>
      </Box>
    </Box>
  );
}
