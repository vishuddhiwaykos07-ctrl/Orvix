import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Member, WorkspaceSummary } from "@git/shared";
import { api } from "../../lib/api";
import { useWorkspace } from "./WorkspaceContext";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../../components/common";
import { Modal } from "./Modal";
import { Invitations, Activity } from "./Collaboration";
export function Team({ userId }: { userId: string }) {
  const { workspace, select } = useWorkspace(),
    client = useQueryClient();
  const [create, setCreate] = useState(false),
    [confirm, setConfirm] = useState<{
      path: string;
      method: string;
      body?: object;
      label: string;
    } | null>(null);
  const path = `/workspaces/${workspace?.id}`;
  const members = useQuery({
    queryKey: ["members", workspace?.id],
    queryFn: () => api<Member[]>(`${path}/members`),
    enabled: !!workspace,
  });
  const [message, setMessage] = useState("");
  const change = useMutation({
    mutationFn: (input: { path: string; method: string; body?: object }) =>
      api<WorkspaceSummary>(input.path, {
        method: input.method,
        ...(input.body ? { body: JSON.stringify(input.body) } : {}),
      }),
    onSuccess: async (data) => {
      await client.invalidateQueries({
        predicate: (q) =>
          ["workspaces", "members", "projects", "tasks", "dashboard"].includes(
            String(q.queryKey[0]),
          ),
      });
      if (create) {
        select(data.id);
        setCreate(false);
      }
      setConfirm(null);
      setMessage("Workspace updated.");
    },
  });
  const admin = workspace?.role === "OWNER" || workspace?.role === "ADMIN";
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">BETTER TOGETHER</span>
          <h1>
            Workspace & team<span className="accent">.</span>
          </h1>
          <p className="muted">Give every teammate a place and a clear role.</p>
        </div>
        <Button onClick={() => setCreate(true)}>New workspace</Button>
      </div>
      <ErrorMessage error={change.error || members.error} />
      <Invitations />
      <p role="status" className="muted">
        {message}
      </p>
      {workspace && (
        <>
          <section className="panel team-settings">
            <h2>{workspace.name}</h2>
            {admin && (
              <form
                key={workspace.id}
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  change.mutate({
                    path,
                    method: "PATCH",
                    body: { name: data.get("name") },
                  });
                }}
              >
                <label>
                  Workspace name
                  <input
                    name="name"
                    defaultValue={workspace.name}
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </label>
                <Button disabled={change.isPending}>Save name</Button>
              </form>
            )}
            <p className="muted">
              Owners manage admins and ownership. Members work on tasks. Guests
              can read projects and discussions.
            </p>
          </section>
          <section className="panel team-settings">
            <div className="panel-heading">
              <h2>People</h2>
              <span className="pill subtle">
                {members.data?.length || 0} members
              </span>
            </div>
            {members.isPending && <p>Loading members…</p>}
            {members.data?.map((member) => (
              <div className="member-row" key={member.userId}>
                <span className="avatar">
                  {member.user.name.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong>
                    {member.user.name}
                    {member.userId === userId ? " (you)" : ""}
                  </strong>
                  <p className="muted">{member.user.email}</p>
                </div>
                {admin &&
                member.role !== "OWNER" &&
                (workspace.role === "OWNER" || member.role !== "ADMIN") ? (
                  <select
                    aria-label={`Role for ${member.user.name}`}
                    value={member.role}
                    onChange={(e) =>
                      setConfirm({
                        path: `${path}/members/${member.userId}`,
                        method: "PATCH",
                        body: { role: e.target.value },
                        label:
                          e.target.value === "OWNER"
                            ? `Transfer workspace ownership to ${member.user.name}? You will become an admin.`
                            : `Change ${member.user.name}'s role?`,
                      })
                    }
                  >
                    {workspace.role === "OWNER" && (
                      <>
                        <option value="OWNER">Owner (transfer)</option>
                        <option value="ADMIN">Admin</option>
                      </>
                    )}
                    <option value="MEMBER">Member</option>
                    <option value="GUEST">Guest</option>
                  </select>
                ) : (
                  <span className="pill subtle">
                    {member.role.toLowerCase()}
                  </span>
                )}
                {member.role !== "OWNER" &&
                  (member.userId === userId ||
                    (admin &&
                      (member.role !== "ADMIN" ||
                        workspace.role === "OWNER"))) && (
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setConfirm({
                          path: `${path}/members/${member.userId}`,
                          method: "DELETE",
                          label:
                            member.userId === userId
                              ? "Leave this workspace?"
                              : "Remove this member? Their project ownership will transfer to the workspace owner and their task assignments will be removed.",
                        })
                      }
                    >
                      {member.userId === userId ? "Leave" : "Remove"}
                    </Button>
                  )}
              </div>
            ))}
            {admin && (
              <form
                className="invite-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  change.mutate({
                    path: `${path}/members`,
                    method: "POST",
                    body: { email: f.get("email"), role: f.get("role") },
                  });
                }}
              >
                <h3>Add a registered teammate</h3>
                <p className="muted">
                  They must already have an Orvix account. Email invitations are
                  available above as in-app invitations.
                </p>
                <div className="inline-form">
                  <label>
                    Email
                    <input
                      type="email"
                      name="email"
                      required
                      placeholder="teammate@example.com"
                    />
                  </label>
                  <label>
                    Role
                    <select name="role">
                      <option value="MEMBER">Member</option>
                      <option value="GUEST">Guest</option>
                      {workspace.role === "OWNER" && (
                        <option value="ADMIN">Admin</option>
                      )}
                    </select>
                  </label>
                  <Button disabled={change.isPending}>Add member</Button>
                </div>
              </form>
            )}
          </section>
        </>
      )}
      {workspace && <Activity />}
      {create && (
        <Modal title="New workspace" close={() => setCreate(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              change.mutate({
                path: "/workspaces",
                method: "POST",
                body: { name: f.get("name") },
              });
            }}
          >
            <label>
              Workspace name
              <input
                name="name"
                minLength={2}
                maxLength={80}
                required
                autoFocus
              />
            </label>
            <ErrorMessage error={change.error} />
            <Button disabled={change.isPending}>Create workspace</Button>
          </form>
        </Modal>
      )}
      {confirm && (
        <Modal title="Confirm change" close={() => setConfirm(null)}>
          <p>{confirm.label}</p>
          <ErrorMessage error={change.error} />
          <div className="form-footer">
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              disabled={change.isPending}
              onClick={() => change.mutate(confirm)}
            >
              Confirm
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
