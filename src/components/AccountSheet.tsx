"use client";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloseIcon from "@mui/icons-material/Close";
import CloudDoneOutlinedIcon from "@mui/icons-material/CloudDoneOutlined";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import FingerprintOutlinedIcon from "@mui/icons-material/FingerprintOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import LoginOutlinedIcon from "@mui/icons-material/LoginOutlined";
import LogoutOutlinedIcon from "@mui/icons-material/LogoutOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import ViewColumnIcon from "@mui/icons-material/ViewColumn";
import WatchLaterOutlinedIcon from "@mui/icons-material/WatchLaterOutlined";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { SettingsPageClient } from "@/components/SettingsPageClient";
import { useCloudLibrary } from "@/context/CloudLibraryContext";
import { navigateAppPath } from "@/lib/appShellNavigation";
import { buildAuthPageHref } from "@/lib/authReturnNavigation";
import { CT_SAFE_BOTTOM } from "@/lib/mobileLandscape";
import { stopActiveWatchPlayer } from "@/lib/watchPlayerLifecycle";

const SHEET_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

export type AccountSheetView = "menu" | "settings";

type AccountSheetContextValue = {
  openAccountSheet: (view?: AccountSheetView) => void;
  closeAccountSheet: () => void;
};

const AccountSheetContext = createContext<AccountSheetContextValue | null>(null);

export function useAccountSheet(): AccountSheetContextValue {
  const ctx = useContext(AccountSheetContext);
  if (!ctx) {
    throw new Error("useAccountSheet must be used within AccountSheetProvider");
  }
  return ctx;
}

/**
 * Account and settings as one half sheet over whatever page is open, including
 * watch. Settings is a view inside the sheet, not a route change.
 */
export function AccountSheetProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<AccountSheetView>("menu");
  const entryRef = useRef<AccountSheetView>("menu");

  const openAccountSheet = useCallback((next: AccountSheetView = "menu") => {
    entryRef.current = next;
    setView(next);
    setOpen(true);
  }, []);

  const closeAccountSheet = useCallback(() => {
    setOpen(false);
  }, []);

  const value = useMemo(
    () => ({ openAccountSheet, closeAccountSheet }),
    [openAccountSheet, closeAccountSheet],
  );

  function back() {
    if (view === "settings" && entryRef.current === "menu") {
      setView("menu");
      return;
    }
    setOpen(false);
  }

  return (
    <AccountSheetContext.Provider value={value}>
      {children}
      {open ? (
        <AccountSheetPanel
          view={view}
          onBack={back}
          onClose={closeAccountSheet}
          onShowSettings={() => setView("settings")}
        />
      ) : null}
    </AccountSheetContext.Provider>
  );
}

function AccountSheetPanel({
  view,
  onBack,
  onClose,
  onShowSettings,
}: {
  view: AccountSheetView;
  onBack: () => void;
  onClose: () => void;
  onShowSettings: () => void;
}) {
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    active: false,
    originY: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  /**
   * Pathname is read only while the sheet is mounted. Reading it from the
   * provider runs during the root loading fallback and fails the static build.
   */
  useEffect(() => {
    if (pathRef.current === pathname) return;
    pathRef.current = pathname;
    onClose();
  }, [pathname, onClose]);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragRef.current = {
      active: true,
      originY: event.clientY,
      lastY: event.clientY,
      lastT: performance.now(),
      velocity: 0,
    };
    const panel = panelRef.current;
    if (panel) panel.style.transition = "none";
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag.active) return;
    const dy = Math.max(0, event.clientY - drag.originY);
    const now = performance.now();
    drag.velocity = (event.clientY - drag.lastY) / Math.max(16, now - drag.lastT);
    drag.lastY = event.clientY;
    drag.lastT = now;
    const panel = panelRef.current;
    if (panel) panel.style.transform = `translate3d(0, ${dy}px, 0)`;
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag.active) return;
    drag.active = false;
    const dy = Math.max(0, event.clientY - drag.originY);
    const panel = panelRef.current;
    if (!panel) return;
    if (dy > 96 || (dy > 36 && drag.velocity > 0.65)) {
      onClose();
      return;
    }
    panel.style.transition = `transform 0.28s ${SHEET_EASE}`;
    panel.style.transform = "translate3d(0, 0, 0)";
  }

  return (
    <Box
      role="presentation"
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: (t) => t.zIndex.modal + 2,
      }}
    >
      <Box
        aria-hidden
        onClick={onClose}
        sx={{
          position: "absolute",
          inset: 0,
          bgcolor: "rgba(0, 0, 0, 0.4)",
        }}
      />
      <Box
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={view === "settings" ? "Settings" : "Account"}
        sx={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          mx: "auto",
          width: "100%",
          maxWidth: 520,
          maxHeight: "min(78dvh, 680px)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          bgcolor: "background.paper",
          boxShadow: "0 -8px 32px rgba(0, 0, 0, 0.28)",
          pb: CT_SAFE_BOTTOM,
          animation: `ct-account-sheet-in 0.32s ${SHEET_EASE}`,
          "@keyframes ct-account-sheet-in": {
            from: { transform: "translate3d(0, 100%, 0)" },
            to: { transform: "translate3d(0, 0, 0)" },
          },
          "@media (prefers-reduced-motion: reduce)": {
            animation: "none",
          },
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
            px: 0.5,
            pt: 1,
            pb: 0.5,
          }}
        >
          {view === "settings" ? (
            <IconButton aria-label="Back" onClick={onBack}>
              <ArrowBackIcon />
            </IconButton>
          ) : (
            <Box sx={{ width: 40 }} />
          )}
          <Box
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            sx={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 0.75,
              minWidth: 0,
              touchAction: "none",
              cursor: "grab",
            }}
          >
            <Box
              aria-hidden
              sx={{
                width: 36,
                height: 5,
                borderRadius: 999,
                bgcolor: "text.disabled",
              }}
            />
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {view === "settings" ? "Settings" : "Account"}
            </Typography>
          </Box>
          <IconButton aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Box>
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
            overscrollBehavior: "contain",
            px: 2,
            pt: 1,
            pb: 2,
          }}
        >
          {view === "settings" ? (
            <SettingsPageClient embedded />
          ) : (
            <AccountSheetMenu onShowSettings={onShowSettings} onClose={onClose} />
          )}
        </Box>
      </Box>
    </Box>
  );
}

function AccountSheetMenu({
  onShowSettings,
  onClose,
}: {
  onShowSettings: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isCloudConfigured, canPersistLibrary, signOutUser, authStatus } =
    useCloudLibrary();

  function go(href: string) {
    onClose();
    stopActiveWatchPlayer();
    navigateAppPath(router, href, pathname);
  }

  function goAuth() {
    const search = window.location.search;
    go(buildAuthPageHref(pathname, search || undefined));
  }

  return (
    <Box>
      <SheetRow
        icon={<HistoryOutlinedIcon />}
        primary="History"
        onClick={() => go("/history")}
      />
      <SheetRow
        icon={<WatchLaterOutlinedIcon />}
        primary="Watch Later"
        onClick={() => go("/watch-later")}
      />
      <SheetRow
        icon={<ViewColumnIcon />}
        primary="Manage saved channels"
        secondary="Pins, searches, and removals"
        onClick={() => go("/library/manage")}
      />
      <SheetRow
        icon={<SettingsOutlinedIcon />}
        primary="Settings"
        secondary="Theme and watch page"
        onClick={onShowSettings}
      />
      <Box sx={{ my: 1, borderTop: 1, borderColor: "divider" }} />
      {!isCloudConfigured ? (
        <SheetRow
          icon={<CloudOffOutlinedIcon />}
          primary="Cloud sync unavailable"
          secondary="Set Supabase env vars to enable auth."
          disabled
        />
      ) : user ? (
        <>
          <SheetRow
            icon={<CloudDoneOutlinedIcon />}
            primary={user.email ?? "Signed in"}
            secondary="Library sync is enabled"
            disabled
          />
          <SheetRow
            icon={<FingerprintOutlinedIcon />}
            primary="Passkeys & account"
            secondary="Sign-in options and device passkeys"
            onClick={goAuth}
          />
          <SheetRow
            icon={<LogoutOutlinedIcon />}
            primary="Sign out"
            onClick={() => {
              onClose();
              void signOutUser();
            }}
          />
        </>
      ) : (
        <SheetRow
          icon={<LoginOutlinedIcon />}
          primary="Sign in or create account"
          secondary="Save your library across devices"
          disabled={authStatus === "loading"}
          onClick={goAuth}
        />
      )}
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: "block", px: 1, pt: 1.5 }}
      >
        {canPersistLibrary
          ? "Your library is saved to your account and syncs across devices."
          : "History, Watch Later, saved channels, and pinned searches require signing in."}
      </Typography>
    </Box>
  );
}

function SheetRow({
  icon,
  primary,
  secondary,
  onClick,
  disabled = false,
}: {
  icon: ReactNode;
  primary: string;
  secondary?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <ListItemButton
      disabled={disabled}
      onClick={onClick}
      sx={{ borderRadius: 2, alignItems: "flex-start" }}
    >
      <ListItemIcon sx={{ minWidth: 40, mt: secondary ? 0.25 : 0 }}>{icon}</ListItemIcon>
      <ListItemText primary={primary} secondary={secondary} />
    </ListItemButton>
  );
}
