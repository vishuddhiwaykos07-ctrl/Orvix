import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { WorkspaceSummary } from "@git/shared";
import { api } from "../../lib/api";
type Context = {
  workspaces: WorkspaceSummary[];
  workspace: WorkspaceSummary | undefined;
  select: (id: string) => void;
  error: Error | null;
  pending: boolean;
};
const WorkspaceContext = createContext<Context | null>(null);
export function WorkspaceProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState(
    () => localStorage.getItem(`git-workspace-${userId}`) || "",
  );
  const query = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => api<WorkspaceSummary[]>("/workspaces"),
  });
  const workspaces = query.data || [];
  const workspace = workspaces.find((w) => w.id === selected) || workspaces[0];
  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        workspace,
        select: (id) => {
          localStorage.setItem(`git-workspace-${userId}`, id);
          setSelected(id);
        },
        error: query.error,
        pending: query.isPending,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}
export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("Workspace provider missing");
  return context;
}
