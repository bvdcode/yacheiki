import { Box, Container, Stack } from "@mui/material";
import { useState, type ReactNode } from "react";
import { useMatch } from "react-router-dom";
import AppUpdatePrompt from "../../shared/AppUpdatePrompt";
import { pageMaxWidth, pagePadding } from "../../shared/pageLayout";
import AccountHeader from "./AccountHeader";
import {
  AccountToolbarContext,
  type WorkbookGuard,
} from "./accountToolbarContext";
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
  catalog,
  children,
  guard,
  setGuard,
}: AccountPage & {
  catalog?: ReactNode;
  children: ReactNode;
  guard: WorkbookGuard | null;
  setGuard: (value: WorkbookGuard | null) => void;
}) {
  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  const [createdId, setCreatedId] = useState<string>();
  const [createdBlank, setCreatedBlank] = useState(false);
  const expanded = !!catalog;
  const atHome = !!useMatch("/");
  const [visitedHome, setVisitedHome] = useState(atHome);
  if (atHome && !visitedHome) {
    setVisitedHome(true);
  }
  const showingCatalog = !!session.user && visitedHome && !sheet;
  return (
    <Stack
      sx={{
        position: "fixed",
        inset: 0,
        display: session.user ? "flex" : "none",
      }}
    >
      {session.user && <AppUpdatePrompt confirm={guard?.confirm} />}
      {session.user && (
        <AccountHeader
          session={session}
          user={user}
          onLogout={onLogout}
          confirmLogout={() => guard?.confirm() ?? Promise.resolve(true)}
          actionsRef={showingCatalog ? setActions : undefined}
          sheet={sheet}
        />
      )}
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
        <AccountToolbarContext
          value={{
            actions,
            createdId,
            createdBlank,
            setCreatedId: (id) => {
              setCreatedId(id);
              if (!id) {
                setCreatedBlank(false);
              }
            },
            setCreatedBlank,
            setSheet,
            setGuard,
          }}
        >
          {showingCatalog && catalog}
          {children}
        </AccountToolbarContext>
      </Container>
    </Stack>
  );
}
