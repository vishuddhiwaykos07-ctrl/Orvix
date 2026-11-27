import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { Bell } from "lucide-react";
import type { Socket } from "socket.io-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { api, getCsrfToken } from "../../lib/api";
import { useWorkspace } from "./WorkspaceContext";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../../components/common";
let activeSocket: Socket | undefined;
export function LiveStatus() {
  const { workspace } = useWorkspace(),
    location = useLocation(),
    client = useQueryClient();
  const [online, setOnline] = useState<string[]>([]),
    [connected, setConnected] = useState(false);
  const pid = location.pathname.match(/^\/projects\/([^/]+)$/)?.[1];
  useEffect(() => {
    const socket = io({
      transports: ["websocket"],
      withCredentials: true,
      auth: { csrfToken: getCsrfToken() },
    });
    activeSocket = socket;
    const seen = new Set<string>();
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        void client.invalidateQueries({
          predicate: (q) => q.queryKey[0] !== "auth",
        });
      }, 200);
    };
    socket.on("connect", () => {
      setConnected(true);
      refresh();
      if (workspace)
        socket.emit("subscribe", {
          workspaceId: workspace.id,
          ...(pid ? { projectId: pid } : {}),
        });
    });
    socket.on("disconnect", () => {
      setConnected(false);
      setOnline([]);
      refresh();
    });
    socket.on("connect_error", () => setConnected(false));
    socket.on("changed", (event: { id: string }) => {
      if (seen.has(event.id)) return;
      seen.add(event.id);
      if (seen.size > 200) seen.delete(seen.values().next().value!);
      refresh();
    });
    socket.on("inbox-changed", refresh);
    socket.on("presence", (data: { users: { name: string }[] }) =>
      setOnline(data.users.map((u) => u.name)),
    );
    const fallback = setInterval(refresh, 30000);
    return () => {
      clearInterval(fallback);
      socket.removeAllListeners();
      socket.disconnect();
      clearTimeout(refreshTimer);
      if (activeSocket === socket) activeSocket = undefined;
    };
  }, [workspace?.id, pid, client]);
  return (
    <span className="live-status" title={online.join(", ")} aria-live="polite">
      {connected
        ? `Live · ${online.length} online`
        : "Reconnecting · updates every 30s"}
    </span>
  );
}
type Invitation = {
  id: string;
  workspaceId: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  workspace?: { name: string };
};
export function Invitations() {
  const { workspace, select } = useWorkspace(),
    client = useQueryClient();
  const admin = workspace?.role === "OWNER" || workspace?.role === "ADMIN";
  const inbox = useQuery({
    queryKey: ["invitations", "inbox"],
    queryFn: () => api<Invitation[]>("/invitations"),
  });
  const sent = useQuery({
    queryKey: ["invitations", workspace?.id],
    queryFn: () =>
      api<Invitation[]>(`/workspaces/${workspace!.id}/invitations`),
    enabled: !!admin,
  });
  const change = useMutation({
    mutationFn: ({
      path,
      method,
      body,
    }: {
      path: string;
      method: string;
      body?: object;
    }) =>
      api<Invitation>(path, {
        method,
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: async (data) => {
      await client.invalidateQueries({
        predicate: (q) =>
          ["workspaces", "invitations", "members", "notifications"].includes(
            String(q.queryKey[0]),
          ),
      });
      if (data.status === "ACCEPTED") select(data.workspaceId);
    },
  });
  return (
    <section className="panel team-settings">
      <h2>Invitations</h2>
      <ErrorMessage error={change.error || inbox.error || sent.error} />
      {inbox.data?.length === 0 && (
        <p className="muted">No invitations waiting for you.</p>
      )}
      {inbox.data?.map((i) => (
        <div className="member-row" key={i.id}>
          <span>
            <strong>{i.workspace?.name}</strong> · {i.role.toLowerCase()}
          </span>
          <Button
            disabled={change.isPending}
            onClick={() =>
              change.mutate({
                path: `/invitations/${i.id}/respond`,
                method: "POST",
                body: { accept: true },
              })
            }
          >
            Accept
          </Button>
          <Button
            variant="ghost"
            disabled={change.isPending}
            onClick={() =>
              change.mutate({
                path: `/invitations/${i.id}/respond`,
                method: "POST",
                body: { accept: false },
              })
            }
          >
            Decline
          </Button>
        </div>
      ))}
      {admin && (
        <>
          <form
            className="invite-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              change.mutate({
                path: `/workspaces/${workspace!.id}/invitations`,
                method: "POST",
                body: { email: f.get("email"), role: f.get("role") },
              });
            }}
          >
            <h3>Invite a teammate</h3>
            <p className="muted">
              Invitations appear when they sign in with this email. Valid for 7
              days. Email delivery is not configured.
            </p>
            <div className="inline-form">
              <label>
                Invitation email
                <input type="email" name="email" required />
              </label>
              <label>
                Invitation role
                <select name="role">
                  <option value="MEMBER">Member</option>
                  <option value="GUEST">Guest</option>
                  {workspace?.role === "OWNER" && (
                    <option value="ADMIN">Admin</option>
                  )}
                </select>
              </label>
              <Button disabled={change.isPending}>Send invitation</Button>
            </div>
          </form>
          {sent.data?.map((i) => (
            <div className="member-row" key={i.id}>
              <span>
                {i.email} ·{" "}
                {new Date(i.expiresAt) < new Date() && i.status === "PENDING"
                  ? "EXPIRED"
                  : i.status}
              </span>
              {i.status === "PENDING" && (
                <Button
                  variant="ghost"
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate({
                      path: `/workspaces/${workspace!.id}/invitations/${i.id}`,
                      method: "DELETE",
                    })
                  }
                >
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
type Notice = {
  id: string;
  workspaceId: string;
  message: string;
  link: string;
  readAt: string | null;
};
export function Notifications() {
  const [open, setOpen] = useState(false),
    { select, workspaces } = useWorkspace(),
    navigate = useNavigate(),
    client = useQueryClient();
  const q = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<{ items: Notice[]; unread: number }>("/notifications"),
  });
  const read = useMutation({
    mutationFn: (id: string) =>
      api(`/notifications/${id}`, { method: "PATCH" }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["notifications"] }),
  });
  return (
    <div className="notifications">
      <button
        className="icon-button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell size={19} />
        {q.data?.unread ? <span>{q.data.unread}</span> : null}
      </button>
      {open && (
        <section
          className="notification-panel panel"
          aria-label="Notification inbox"
        >
          <div className="panel-heading">
            <strong>Notifications</strong>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
          <ErrorMessage error={q.error || read.error} />
          <Button
            variant="ghost"
            disabled={read.isPending}
            onClick={() => read.mutate("all")}
          >
            Mark all read
          </Button>
          {q.data?.items.length === 0 && (
            <p className="muted">You’re all caught up.</p>
          )}
          {q.data?.items.map((n) => (
            <button
              key={n.id}
              className="notice-row"
              onClick={() => {
                read.mutate(n.id);
                if (workspaces.some((w) => w.id === n.workspaceId))
                  select(n.workspaceId);
                navigate(n.link);
                setOpen(false);
              }}
            >
              {!n.readAt && "● "}
              {n.message}
            </button>
          ))}
          <small>Latest 50 notifications</small>
        </section>
      )}
    </div>
  );
}
type Message = {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string };
};
export function Discussion({
  base,
  readOnly,
}: {
  base: string;
  readOnly: boolean;
}) {
  const client = useQueryClient(),
    [body, setBody] = useState(""),
    [typing, setTyping] = useState(""),
    last = useRef(0);
  const pid = base.split("/").pop();
  const q = useQuery({
    queryKey: ["messages", base],
    queryFn: () => api<Message[]>(`${base}/messages`),
  });
  const post = useMutation({
    mutationFn: () =>
      api(`${base}/messages`, {
        method: "POST",
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => {
      setBody("");
      activeSocket?.emit("typing", { projectId: pid, active: false });
      void client.invalidateQueries({ queryKey: ["messages", base] });
    },
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const listener = (e: {
      projectId: string;
      name: string;
      active: boolean;
    }) => {
      if (e.projectId !== pid) return;
      setTyping(e.active ? `${e.name} is typing…` : "");
      clearTimeout(timer);
      timer = setTimeout(() => setTyping(""), 3000);
    };
    const socket = activeSocket;
    socket?.on("typing", listener);
    return () => {
      clearTimeout(timer);
      socket?.off("typing", listener);
    };
  }, [pid]);
  return (
    <section className="panel team-settings">
      <h2>Project discussion</h2>
      <ErrorMessage error={q.error || post.error} />
      <div className="discussion-list">
        {[...(q.data || [])].reverse().map((m) => (
          <article key={m.id}>
            <strong>{m.author.name}</strong>
            <small> · {new Date(m.createdAt).toLocaleString()}</small>
            <p className="message-body">{m.body}</p>
          </article>
        ))}
        {q.data?.length === 0 && (
          <p className="muted">Start the conversation.</p>
        )}
      </div>
      <small>Latest 50 messages</small>
      <p role="status">{typing}</p>
      {!readOnly && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            post.mutate();
          }}
        >
          <label>
            Message
            <textarea
              rows={3}
              required
              maxLength={4000}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (Date.now() - last.current > 1000) {
                  last.current = Date.now();
                  activeSocket?.emit("typing", {
                    projectId: pid,
                    active: true,
                  });
                }
              }}
            />
          </label>
          <Button disabled={post.isPending || !body.trim()}>
            Send message
          </Button>
        </form>
      )}
    </section>
  );
}
type FileRecord = {
  id: string;
  name: string;
  size: number;
  uploaderId: string;
};
export function Attachments({
  base,
  readOnly,
  admin,
  userId,
}: {
  base: string;
  readOnly: boolean;
  admin: boolean;
  userId: string;
}) {
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["attachments", base],
    queryFn: () => api<FileRecord[]>(base),
  });
  const change = useMutation({
    mutationFn: ({ file, id }: { file?: File; id?: string }) => {
      const form = new FormData();
      if (file) form.append("file", file);
      return api(id ? `${base}/${id}` : base, {
        method: id ? "DELETE" : "POST",
        body: file ? form : undefined,
      });
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["attachments", base] }),
  });
  return (
    <section className="team-settings">
      <h3>Attachments</h3>
      <ErrorMessage error={q.error || change.error} />
      {q.data?.map((f) => (
        <div className="member-row" key={f.id}>
          <a href={`/api${base}/${f.id}/download`}>
            {f.name} ({Math.ceil(f.size / 1024)} KB)
          </a>
          {!readOnly && (admin || f.uploaderId === userId) && (
            <Button
              variant="ghost"
              disabled={change.isPending}
              onClick={() => change.mutate({ id: f.id })}
            >
              Remove file
            </Button>
          )}
        </div>
      ))}
      {!readOnly && (
        <label>
          Upload attachment
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.pdf,.txt,.md,.csv,.json"
            disabled={change.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) change.mutate({ file });
              e.target.value = "";
            }}
          />
          <small>
            Up to 5 MB each · 25 files per task · 100 MB per workspace
          </small>
        </label>
      )}
    </section>
  );
}
export function Activity() {
  const { workspace } = useWorkspace(),
    [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["activity", workspace?.id, page],
    queryFn: () =>
      api<
        {
          id: string;
          action: string;
          createdAt: string;
          user: { name: string } | null;
        }[]
      >(`/workspaces/${workspace!.id}/activity?page=${page}`),
    enabled: !!workspace,
  });
  return (
    <section className="panel team-settings">
      <h2>Workspace activity</h2>
      <ErrorMessage error={q.error} />
      {q.data?.map((a) => (
        <article className="member-row" key={a.id}>
          <span>
            <strong>{a.user?.name || "Former member"}</strong> · {a.action}
            <br />
            <small>{new Date(a.createdAt).toLocaleString()}</small>
          </span>
        </article>
      ))}
      <div className="pagination">
        <Button
          variant="ghost"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          Earlier page
        </Button>
        <span>Page {page}</span>
        <Button
          variant="ghost"
          disabled={(q.data?.length || 0) < 30}
          onClick={() => setPage(page + 1)}
        >
          Older activity
        </Button>
      </div>
    </section>
  );
}
