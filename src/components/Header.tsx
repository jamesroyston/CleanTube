"use client";

import SearchIcon from "@mui/icons-material/Search";
import IconButton from "@mui/material/IconButton";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import Toolbar from "@mui/material/Toolbar";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { AccountMenu } from "@/components/AccountMenu";
import { CleanTubeLogo } from "@/components/CleanTubeLogo";
import { SearchOverlay } from "@/components/SearchOverlay";
import { WatchHeaderBackButton } from "@/components/WatchHeaderBackButton";
import { useCloudLibrary } from "@/context/CloudLibraryContext";
import { useHeaderScroll } from "@/context/HeaderScrollContext";
import { useSearchOverlay } from "@/context/SearchOverlayContext";
import {
  useCompactViewport,
  useScrollRevealHeader,
} from "@/hooks/useCompactViewport";
import { useNavigationProgress } from "@/context/NavigationProgressContext";
import { useWatchBackTarget } from "@/hooks/useWatchBackTarget";
import {
  navigateAppPath,
  shouldReplaceAppNavigation,
} from "@/lib/appShellNavigation";
import {
  getLastSearchSort,
  setLastSearchQuery,
  setLastSearchSort,
} from "@/lib/lastSearchSession";
import type { SearchSortMode } from "@/lib/uploadedAtSort";
import {
  channelPageHrefFromToken,
  extractChannelRouteTokenFromUrl,
  extractVideoIdFromUrl,
  isLikelyYouTubeUrl,
} from "@/lib/youtube";
import { CT_SAFE_LEFT, CT_SAFE_RIGHT, CT_SAFE_TOP, MOBILE_LANDSCAPE } from "@/lib/mobileLandscape";
import {
  playbackParams,
  primeYouTubePlayback,
} from "@/lib/primeYouTubePlayback";
import { extractStartSecondsFromYoutubeInput } from "@/lib/youtubeTime";
import { isYoutubeShortsUrl } from "@/lib/youtubeUrl";
import {
  normalizeResultSortParam,
  normalizeSearchSortParam,
} from "@/lib/uploadedAtSort";
import { stopActiveWatchPlayer } from "@/lib/watchPlayerLifecycle";

import { drawerRailTransition } from "@/components/ChannelsSidebar";
import { tintedGlassSx } from "@/theme/glass";

/** Browse layouts: stacked header (mobile) vs fixed bar inset by library rail (`md+`). */
export type BrowseHeaderLayout =
  | { mode: "mobile" }
  | { mode: "desktopRailMini"; railWidthPx: number };

export type HeaderProps = {
  leading?: ReactNode;
  browseLayout?: BrowseHeaderLayout;
  /** Touch/PWA bottom nav: logo-only top bar (search/account/library in bottom bar). */
  showBottomNav?: boolean;
};

export const Header = forwardRef<HTMLDivElement, HeaderProps>(
  function Header(
    { leading, browseLayout = { mode: "mobile" }, showBottomNav = false },
    ref,
  ) {
    const theme = useTheme();
    const compactSearch = useCompactViewport();
    const scrollRevealHeader = useScrollRevealHeader();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { start, done } = useNavigationProgress();
    const { addRecentSearch, getRecentSearches } = useCloudLibrary();
    const {
      registerOpenSearchOverlay,
      searchOverlayOpen,
      setSearchOverlayOpen,
    } = useSearchOverlay();
    const { headerRevealProgress, headerOverlayActive } = useHeaderScroll();
    const [isPending, startTransition] = useTransition();
    const hadPendingRef = useRef(false);
    const qParam = searchParams.get("q") ?? "";
    const [query, setQuery] = useState(qParam);
    const [searchSortDraft, setSearchSortDraft] =
      useState<SearchSortMode>("relevance");
    const searchOverlayHistoryPushedRef = useRef(false);
    const [overlayQuery, setOverlayQuery] = useState("");
    const [recentList, setRecentList] = useState<string[]>([]);

    useEffect(() => {
      setQuery(qParam);
    }, [qParam]);

    useEffect(() => {
      const explicit = searchParams.get("searchSort");
      const legacySort = searchParams.get("sort");
      const qPresent = Boolean(searchParams.get("q")?.trim());

      if (pathname === "/" && qPresent) {
        if (explicit != null) {
          setSearchSortDraft(normalizeSearchSortParam(explicit));
          return;
        }
        if (legacySort === "newest") {
          setSearchSortDraft("newest");
          return;
        }
        setSearchSortDraft("relevance");
        return;
      }

      if (explicit != null) {
        setSearchSortDraft(normalizeSearchSortParam(explicit));
        return;
      }
      if (legacySort === "newest") {
        setSearchSortDraft("newest");
        return;
      }
      setSearchSortDraft(getLastSearchSort());
    }, [pathname, searchParams]);

    useEffect(() => {
      if (isPending) {
        hadPendingRef.current = true;
        start();
        return;
      }
      if (hadPendingRef.current) {
        hadPendingRef.current = false;
        done();
      }
    }, [done, isPending, start]);

    const closeSearchOverlay = useCallback((fromPopState = false) => {
      setSearchOverlayOpen(false);
      if (fromPopState) {
        searchOverlayHistoryPushedRef.current = false;
        return;
      }
      if (searchOverlayHistoryPushedRef.current) {
        searchOverlayHistoryPushedRef.current = false;
        window.history.back();
      }
    }, []);

    const openSearchOverlay = useCallback(() => {
      setRecentList(getRecentSearches());
      setOverlayQuery(query.trim() ? query : "");
      setSearchOverlayOpen(true);
      if (!searchOverlayHistoryPushedRef.current) {
        window.history.pushState(
          { cleantubeOverlay: "search" },
          "",
          window.location.href,
        );
        searchOverlayHistoryPushedRef.current = true;
      }
    }, [getRecentSearches, query]);

    useEffect(() => {
      const onPopState = () => {
        if (searchOverlayHistoryPushedRef.current) {
          closeSearchOverlay(true);
        }
      };
      window.addEventListener("popstate", onPopState);
      return () => window.removeEventListener("popstate", onPopState);
    }, [closeSearchOverlay]);

    useEffect(() => {
      registerOpenSearchOverlay(openSearchOverlay);
      return () => registerOpenSearchOverlay(null);
    }, [openSearchOverlay, registerOpenSearchOverlay]);

    function commitSearchLatestPreference(prefersLatest: boolean) {
      const mode: SearchSortMode = prefersLatest ? "newest" : "relevance";
      setSearchSortDraft(mode);
      setLastSearchSort(mode);
    }

    function runSearch(trimmed: string) {
      const sort = searchSortDraft;
      setQuery(trimmed);
      if (trimmed && isLikelyYouTubeUrl(trimmed)) {
        const fromUrl = extractVideoIdFromUrl(trimmed);
        if (fromUrl) {
          if (isYoutubeShortsUrl(trimmed)) {
            primeYouTubePlayback(fromUrl, playbackParams());
            start();
            startTransition(() => {
              closeSearchOverlay(true);
              router.push(`/shorts/${fromUrl}`);
            });
            return;
          }
          const startSeconds = extractStartSecondsFromYoutubeInput(trimmed);
          const qs =
            startSeconds != null && startSeconds > 0
              ? `?t=${encodeURIComponent(String(startSeconds))}`
              : "";
          primeYouTubePlayback(
            fromUrl,
            playbackParams(
              startSeconds != null && startSeconds > 0 ? startSeconds : undefined,
            ),
          );
          start();
          startTransition(() => {
            closeSearchOverlay(true);
            router.push(`/watch/${fromUrl}${qs}`);
          });
          return;
        }
        const channelToken = extractChannelRouteTokenFromUrl(trimmed);
        if (channelToken) {
          start();
          startTransition(() => {
            closeSearchOverlay(true);
            router.push(channelPageHrefFromToken(channelToken));
          });
          return;
        }
      }
      if (!trimmed) {
        start();
        startTransition(() => {
          closeSearchOverlay(true);
          if (pathname === "/" && searchParams.toString() === "") {
            router.refresh();
          } else {
            navigateAppPath(router, "/", pathname);
          }
        });
        return;
      }
      setLastSearchQuery(trimmed);
      setLastSearchSort(sort);
      void addRecentSearch(trimmed);
      const qs = new URLSearchParams();
      qs.set("q", trimmed);
      const resultSort = normalizeResultSortParam(
        searchParams.get("resultSort") ?? searchParams.get("sort"),
      );
      if (sort !== "relevance") {
        qs.set("searchSort", sort);
      }
      if (resultSort !== "search") qs.set("resultSort", resultSort);
      const href = `/?${qs.toString()}`;
      const currentSearch = searchParams.toString();
      const currentHref = `${pathname}${currentSearch ? `?${currentSearch}` : ""}`;
      start();
      startTransition(() => {
        closeSearchOverlay(true);
        if (currentHref === href) {
          router.refresh();
        } else {
          navigateAppPath(router, href, pathname);
        }
      });
    }

    const desktopRail =
      browseLayout.mode === "desktopRailMini" ? browseLayout.railWidthPx : null;

    const displayQuery = query.trim() || "";
    const showScrollRevealHeader =
      scrollRevealHeader && desktopRail == null && headerOverlayActive;
    const revealProgress = showScrollRevealHeader ? headerRevealProgress : 0;
    const watchBack = useWatchBackTarget();
    const showWatchBack = watchBack != null;

    const logoLink = (
      <Box
        component={Link}
        href="/"
        replace={shouldReplaceAppNavigation(pathname, "/")}
        aria-label="CleanTube home"
        onClick={() => {
          if (pathname.startsWith("/watch/")) stopActiveWatchPlayer();
        }}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.75,
          color: "text.primary",
          textDecoration: "none",
          flexShrink: 0,
          minWidth: 0,
        }}
      >
        <CleanTubeLogo size={showBottomNav ? 22 : 26} />
        <Typography
          variant="h6"
          sx={{
            fontWeight: 600,
            fontSize: showBottomNav ? "1rem" : "1.0625rem",
            letterSpacing: "-0.02em",
            whiteSpace: "nowrap",
          }}
        >
          CleanTube
        </Typography>
      </Box>
    );

    const appBar = (
        <AppBar
          ref={ref}
          component="header"
          data-browse-header
          {...(desktopRail != null ? { "data-desktop-header-rail-inset": "" } : {})}
          position={
            showScrollRevealHeader
              ? "fixed"
              : desktopRail != null
                ? "fixed"
                : "sticky"
          }
          elevation={revealProgress > 0.7 ? 1 : 0}
          color="default"
          sx={[
            {
              ...tintedGlassSx,
              pt: CT_SAFE_TOP,
              pl: CT_SAFE_LEFT,
              pr: CT_SAFE_RIGHT,
              boxSizing: "border-box",
              zIndex: showScrollRevealHeader
                ? (t) => t.zIndex.modal - 1
                : (t) => t.zIndex.drawer + 1,
            },
            showScrollRevealHeader
              ? {
                  top: 0,
                  left: 0,
                  right: 0,
                  transform: `translate3d(0, calc((1 - ${revealProgress}) * -100%), 0)`,
                  /** Interactive as soon as it starts revealing so the first tap lands. */
                  pointerEvents: revealProgress > 0 ? "auto" : "none",
                  willChange: "transform",
                  /** JS rAF drives transform — CSS transition here fights it and flickers on idle hide. */
                  transition: "none",
                }
              : desktopRail != null
              ? {
                  transition: drawerRailTransition(theme),
                  left: `${desktopRail}px`,
                  right: 0,
                  width: "auto",
                  ml: 0,
                  mr: 0,
                }
              : {
                  position: "sticky",
                  top: 0,
                },
            /** Landscape phones: nav lives in the right-edge rail instead. */
            showBottomNav ? { [MOBILE_LANDSCAPE]: { display: "none" } } : null,
            pathname.startsWith("/shorts/") ? { display: "none" } : null,
          ]}
        >
          <Toolbar
            sx={{
              alignItems: "center",
              flexWrap: "nowrap",
              gap: compactSearch ? 0.5 : 1.5,
              py: { xs: 0.25, sm: 0.5 },
              px: { xs: 1, sm: 2 },
              minHeight: { xs: 44, sm: 52 },
              display: "flex",
              ...(showBottomNav
                ? { justifyContent: "flex-start" }
                : undefined),
            }}
          >
            {showBottomNav ? (
              <>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 0.5,
                  minWidth: 0,
                  /** Back + logo stay pinned to the left edge of the bar. */
                  mr: "auto",
                }}
              >
                {showWatchBack && watchBack ? (
                  <WatchHeaderBackButton target={watchBack} />
                ) : null}
                {logoLink}
              </Box>
              <IconButton
                aria-label="Search"
                aria-haspopup="dialog"
                aria-expanded={searchOverlayOpen}
                onClick={openSearchOverlay}
                sx={{ color: "text.primary" }}
              >
                <SearchIcon />
              </IconButton>
              <AccountMenu />
              </>
            ) : (
              <>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: compactSearch ? 0.5 : 1,
                    flexShrink: 0,
                    minWidth: 0,
                  }}
                >
                  {leading ? (
                    <Box data-desktop-header-chrome sx={{ display: "contents" }}>
                      {leading}
                    </Box>
                  ) : null}
                  {showWatchBack && watchBack ? (
                    <WatchHeaderBackButton target={watchBack} />
                  ) : null}
                  {logoLink}
                </Box>

                <Box data-desktop-header-chrome sx={{ display: "contents" }}>
                  <Box
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      justifyContent: "center",
                      mx: compactSearch ? 0.25 : 1,
                    }}
                  >
                    <TextField
                      size="small"
                      fullWidth
                      variant="outlined"
                      placeholder="Search or paste a YouTube URL"
                      value={displayQuery}
                      onClick={openSearchOverlay}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openSearchOverlay();
                        }
                      }}
                      slotProps={{
                        input: {
                          readOnly: true,
                          "aria-label": "Open search",
                          "aria-haspopup": "dialog",
                          "aria-expanded": searchOverlayOpen,
                          startAdornment: (
                            <InputAdornment position="start">
                              <SearchIcon color="action" fontSize="small" />
                            </InputAdornment>
                          ),
                        },
                      }}
                      sx={{
                        minWidth: 0,
                        maxWidth: compactSearch ? "100%" : 680,
                        cursor: "pointer",
                        "& .MuiInputBase-input": { cursor: "pointer" },
                      }}
                    />
                  </Box>

                  <Box sx={{ flexShrink: 0 }}>
                    <AccountMenu />
                  </Box>
                </Box>
              </>
            )}
          </Toolbar>
        </AppBar>
    );

    /**
     * Mobile experience (`showBottomNav`): search is a full-screen sheet with its own
     * header (close + field + cancel). Hide the logo-only browse bar while open so we
     * do not stack two top chrome rows or fight the safe area.
     */
    /**
     * Phone watch is the sheet. Leaving this bar mounted keeps the back arrow
     * and logo on screen above an empty content well, which reads as the old
     * page sitting under the sheet.
     */
    const hideBrowseHeaderForWatch =
      showBottomNav && pathname.startsWith("/watch/");
    const hideBrowseHeaderForSearch =
      showBottomNav && searchOverlayOpen;

    return (
      <>
        {hideBrowseHeaderForSearch || hideBrowseHeaderForWatch ? null : appBar}

        <SearchOverlay
          open={searchOverlayOpen}
          compact={compactSearch}
          mobileExperience={showBottomNav}
          query={overlayQuery}
          searchSortDraft={searchSortDraft}
          recentList={recentList}
          onClose={() => closeSearchOverlay()}
          onQueryChange={setOverlayQuery}
          onRecentListChange={setRecentList}
          onSearchSortChange={commitSearchLatestPreference}
          onSubmit={runSearch}
        />
      </>
    );
  },
);

Header.displayName = "Header";
