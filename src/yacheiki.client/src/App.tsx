import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Container,
  Stack,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
} from "react-router-dom";
import {
  readSession,
  sessionKey,
  type SessionUser,
} from "./features/accounts/accountsApi";
import AccountPageLayout from "./features/accounts/AccountPageLayout";
import AccountLayout from "./features/accounts/AccountLayout";
import type { WorkbookGuard } from "./features/accounts/accountToolbarContext";
import AdminPage from "./features/accounts/AdminPage";
import McpConsentPage from "./features/accounts/McpConsentPage";
import { mcpConsentPath } from "./features/accounts/mcpApi";
import ProfilePage from "./features/accounts/ProfilePage";
import SignInForm from "./features/accounts/SignInForm";
import UserPreferencesProvider from "./features/accounts/UserPreferencesProvider";
import DocumentsPage from "./features/documents/DocumentsPage";
import WorkbookPage from "./features/documents/WorkbookPage";
import { apiErrorMessage } from "./shared/apiErrorMessage";
import PageProgress from "./shared/PageProgress";

export default function App() {
  const { t } = useTranslation();
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const inWorkbook = !!useMatch("/documents/:id");
  const sharedWorkbook = useMatch("/share/:id");
  const [workbookUser, setWorkbookUser] = useState<SessionUser | null>(null);
  const [guard, setGuard] = useState<WorkbookGuard | null>(null);
  const [openIdOutcome, setOpenIdOutcome] = useState(() =>
    new URLSearchParams(search).get("openid"),
  );
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => readSession(signal),
    retry: false,
    networkMode: "always",
    refetchOnReconnect: true,
  });

  useEffect(() => {
    const next = new URLSearchParams(search);
    if (next.has("openid")) {
      next.delete("openid");
      void navigate(
        { pathname, search: next.toString(), hash },
        { replace: true },
      );
    }
  }, [pathname, search, hash, navigate]);

  const notice =
    openIdOutcome === "failed" ? (
      <Alert
        severity="error"
        onClose={() => setOpenIdOutcome(null)}
        sx={{ mb: 2.5 }}
      >
        {t("auth.openIdError")}
      </Alert>
    ) : null;

  const signedIn = session.data?.user;
  const switchingAccount = Boolean(
    inWorkbook &&
    signedIn &&
    workbookUser &&
    signedIn.id !== workbookUser.id &&
    guard?.hasPending(),
  );
  if (
    inWorkbook &&
    signedIn &&
    !switchingAccount &&
    workbookUser !== signedIn
  ) {
    setWorkbookUser(signedIn);
  } else if (!inWorkbook && workbookUser) {
    setWorkbookUser(null);
  }

  if (!session.data) {
    if (!session.isError) {
      return <PageProgress />;
    }

    return (
      <Container
        component="main"
        maxWidth="sm"
        sx={{ flex: 1, display: "grid", placeItems: "center" }}
      >
        <Stack spacing={2}>
          <Alert severity="error">
            <AlertTitle>{t("auth.loadError")}</AlertTitle>
            {apiErrorMessage(session.error, t)}
          </Alert>
          <Button variant="outlined" onClick={() => void session.refetch()}>
            {t("common.retry")}
          </Button>
        </Stack>
      </Container>
    );
  }

  if (sharedWorkbook) {
    const link = hash.slice(1);
    return link ? (
      <Box sx={{ position: "fixed", inset: 0, display: "flex" }}>
        <WorkbookPage session={session.data} guestLink={link} />
      </Box>
    ) : (
      <Container component="main">
        <Alert severity="error">{t("docs.denied")}</Alert>
      </Container>
    );
  }

  const workbookSession = switchingAccount
    ? { ...session.data, user: null }
    : session.data;
  const { requestToken, setupRequired } = session.data;
  const user = workbookSession.user ?? (inWorkbook ? workbookUser : null);
  const login = !workbookSession.user && (
    <AccountLayout session={session.data}>
      {notice}
      {switchingAccount && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
            <span>
              {t("docs.signInToKeepEdits", {
                username: workbookUser?.username,
              })}
            </span>
            <Button
              size="small"
              color="inherit"
              onClick={() => setWorkbookUser(null)}
            >
              {t("docs.discardAndContinue")}
            </Button>
          </Stack>
        </Alert>
      )}
      <SignInForm
        key={String(setupRequired)}
        session={session.data}
        resume={!!user}
      />
    </AccountLayout>
  );
  if (!user) {
    return login;
  }

  const account = {
    session: workbookSession,
    user,
    notice,
    onLogout: () => {
      setWorkbookUser(null);
      setOpenIdOutcome(null);
    },
  };
  return (
    <UserPreferencesProvider key={user.id} user={user}>
      <Routes>
        <Route
          element={
            <AccountPageLayout
              catalog={<DocumentsPage {...account} />}
              guard={guard}
              setGuard={setGuard}
              {...account}
            >
              <Outlet />
            </AccountPageLayout>
          }
        >
          <Route index element={null} />
          <Route
            path="/documents/:id"
            element={<WorkbookPage key={pathname} {...account} />}
          />
        </Route>
        <Route
          element={
            <AccountPageLayout {...account} guard={guard} setGuard={setGuard}>
              <Outlet />
            </AccountPageLayout>
          }
        >
          <Route
            path={mcpConsentPath}
            element={<McpConsentPage requestToken={requestToken} />}
          />
          <Route
            path="/profile"
            element={<ProfilePage session={session.data} user={user} />}
          />
          <Route
            path="/admin"
            element={
              user.isAdmin ? (
                <AdminPage requestToken={requestToken} />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {login}
    </UserPreferencesProvider>
  );
}
