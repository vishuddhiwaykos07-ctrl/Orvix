import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Auth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { Logo } from "../components/common";
import { AuthPage } from "../features/auth/AuthPage";
import { Shell } from "../layouts/Shell";
import { WorkspaceProvider } from "../features/work/WorkspaceContext";
export function App() {
  const client = useQueryClient();
  const auth = useQuery({
    queryKey: ["auth"],
    queryFn: () => api<Auth>("/auth/me"),
  });
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    if (auth.data?.user.theme && !localStorage.getItem("git-theme"))
      setTheme(auth.data.user.theme);
  }, [auth.data?.user.theme, setTheme]);
  if (auth.isPending)
    return (
      <div className="loading" role="status">
        <Logo />
        <div className="skeleton" />
        Opening your workspace…
      </div>
    );
  if (!auth.data)
    return (
      <AuthPage
        onSuccess={(data) => {
          client.removeQueries({
            predicate: (query) => query.queryKey[0] !== "auth",
          });
          client.setQueryData(["auth"], data);
        }}
      />
    );
  return (
    <WorkspaceProvider key={auth.data.user.id} userId={auth.data.user.id}>
      <Shell user={auth.data.user} theme={theme} setTheme={setTheme} />
    </WorkspaceProvider>
  );
}
