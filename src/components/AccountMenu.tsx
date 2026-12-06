"use client";

import AccountCircleOutlinedIcon from "@mui/icons-material/AccountCircleOutlined";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

import { useAccountSheet } from "@/components/AccountSheet";
import { useCloudLibrary } from "@/context/CloudLibraryContext";

function emailLocalPart(email: string | undefined): string {
  if (!email?.trim()) return "";
  const at = email.indexOf("@");
  return at > 0 ? email.slice(0, at) : email.trim();
}

/** Opens the account half sheet. The sheet closes itself when a page link is chosen. */
export function AccountMenu() {
  const theme = useTheme();
  const compactAccount = useMediaQuery(theme.breakpoints.down("md"));
  const { openAccountSheet } = useAccountSheet();
  const { user } = useCloudLibrary();
  const signedInColor = user ? "success" : "inherit";
  const accountLabel = user ? emailLocalPart(user.email ?? undefined) : "";
  const accountTooltip = user?.email?.trim() ?? "Account";

  return (
    <Tooltip title={accountTooltip}>
      <span>
        {user && !compactAccount ? (
          <Button
            aria-label="Account"
            aria-haspopup="dialog"
            color="inherit"
            onClick={() => openAccountSheet()}
            startIcon={<AccountCircleOutlinedIcon sx={{ color: "success.main" }} />}
            sx={{
              minWidth: 0,
              maxWidth: 220,
              textTransform: "none",
              color: "text.primary",
              px: 1,
            }}
          >
            <Typography variant="body2" component="span" noWrap sx={{ minWidth: 0 }}>
              {accountLabel || "Account"}
            </Typography>
          </Button>
        ) : (
          <IconButton
            aria-label="Account"
            aria-haspopup="dialog"
            color={signedInColor}
            onClick={() => openAccountSheet()}
          >
            <AccountCircleOutlinedIcon />
          </IconButton>
        )}
      </span>
    </Tooltip>
  );
}
