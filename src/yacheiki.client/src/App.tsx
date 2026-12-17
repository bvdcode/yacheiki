import { Alert, AlertTitle, Button, Container, Stack } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { readSession, sessionKey } from "./features/accounts/accountsApi";
import AccountPageLayout from "./features/accounts/AccountPageLayout";
import AccountLayout from "./features/accounts/AccountLayout";
import AdminPage from "./features/accounts/AdminPage";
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

  const { user, requestToken, setupRequired } = session.data;
  if (!user) {
    return (
      <AccountLayout session={session.data}>
        {notice}
        <SignInForm key={String(setupRequired)} session={session.data} />
      </AccountLayout>
    );
  }

  const account = {
    session: session.data,
    user,
    notice,
    onLogout: () => setOpenIdOutcome(null),
  };
  return (
    <UserPreferencesProvider key={user.id} user={user}>
      <Routes>
        <Route
          element={
            <AccountPageLayout
              catalog={<DocumentsPage {...account} />}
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
            <AccountPageLayout {...account}>
              <Outlet />
            </AccountPageLayout>
          }
        >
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
    </UserPreferencesProvider>
  );
}
