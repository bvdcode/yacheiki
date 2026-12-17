import { Box, Container, Stack } from "@mui/material";
import { useState, type ReactNode } from "react";
import { pageMaxWidth, pagePadding } from "../../shared/pageLayout";
import AccountHeader from "./AccountHeader";
import { AccountToolbarContext } from "./accountToolbarContext";
import type { SessionStatus, SessionUser } from "./accountsApi";

export type AccountPage = {
  session: SessionStatus;
  user: SessionUser;
  onLogout: () => void;
  notice: ReactNode;
};

export default function AccountPageLayout({
  session,
  user,
  onLogout,
  notice,
  expanded,
  children,
}: AccountPage & {
  expanded?: boolean;
  children: ReactNode;
}) {
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [guard, setGuard] = useState<{ confirm: () => boolean } | null>(null);
  return (
    <Stack sx={{ position: "fixed", inset: 0 }}>
      <AccountHeader
        session={session}
        user={user}
        onLogout={onLogout}
        confirmLogout={() => guard?.confirm() ?? true}
        expanded={expanded}
        pageToolbarRef={setToolbar}
      />
      <Container
        component="main"
        disableGutters={expanded}
        maxWidth={expanded ? false : pageMaxWidth}
        sx={{
          flex: 1,
          minHeight: 0,
          p: expanded ? 0 : pagePadding,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {notice && (
          <Box
            sx={
              expanded
                ? {
                    px: { xs: pagePadding.xs, sm: 0 },
                    pt: { xs: pagePadding.xs, sm: 0 },
                  }
                : undefined
            }
          >
            {notice}
          </Box>
        )}
        <AccountToolbarContext value={{ toolbar, setGuard }}>
          {children}
        </AccountToolbarContext>
      </Container>
    </Stack>
  );
}
