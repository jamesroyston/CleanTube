"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useLayoutEffect, useRef, useState } from "react";

type ShortsCardCaptionProps = {
  text: string;
};

function isPlaceholderTitle(text: string): boolean {
  return text.trim().toLowerCase() === "short";
}

/**
 * One-line title along the bottom of a shorts thumbnail.
 * The title is repeated only when it overflows, so a short label is not shown twice.
 */
export function ShortsCardCaption({ text }: ShortsCardCaptionProps) {
  const label = text.trim();
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const measure = () => {
      setOverflows(inner.scrollWidth > outer.clientWidth + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    return () => observer.disconnect();
  }, [label]);

  if (!label || isPlaceholderTitle(label)) return null;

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
        ref={outerRef}
        sx={{
          overflow: "hidden",
          width: "100%",
        }}
      >
        <Box
          sx={{
            display: "flex",
            width: "max-content",
            ...(overflows
              ? {
                  "@keyframes shorts-card-caption": {
                    from: { transform: "translateX(0)" },
                    to: { transform: "translateX(-50%)" },
                  },
                  animation: "shorts-card-caption 10s linear infinite",
                  "@media (prefers-reduced-motion: reduce)": {
                    animation: "none",
                  },
                }
              : {}),
          }}
        >
          <Typography
            ref={innerRef}
            variant="body2"
            component="span"
            sx={{
              px: 1.5,
              color: "#fff",
              fontWeight: 700,
              whiteSpace: "nowrap",
              lineHeight: 1.3,
            }}
          >
            {label}
          </Typography>
          {overflows ? (
            <Typography
              variant="body2"
              component="span"
              aria-hidden
              sx={{
                px: 1.5,
                color: "#fff",
                fontWeight: 700,
                whiteSpace: "nowrap",
                lineHeight: 1.3,
                "@media (prefers-reduced-motion: reduce)": { display: "none" },
              }}
            >
              {label}
            </Typography>
          ) : null}
        </Box>
      </Box>
    </Box>
  );
}
