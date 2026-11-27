import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useWorkspace } from "./WorkspaceContext";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../../components/common";
import { TeamBalance, Achievements, Templates } from "./Premium";
type Project = {
  id: string;
  name: string;
  dueDate: string | null;
  archived: boolean;
  _count: { tasks: number };
};
type Analytics = {
  projects: Project[];
  tasksTotal: number;
  completed: number;
  overdue: number;
  completionRate: number;
  byStatus: Record<string, number>;
};
export function Analytics() {
  const { workspace } = useWorkspace();
  const q = useQuery({
    queryKey: ["analytics", workspace?.id],
    queryFn: () => api<Analytics>(`/workspaces/${workspace!.id}/analytics`),
    enabled: !!workspace,
  });
  const reports = useQuery({
    queryKey: ["reports", workspace?.id],
    queryFn: () =>
      api<
        {
          id: string;
          name: string;
          total: number;
          done: number;
          overdue: number;
        }[]
      >(`/workspaces/${workspace!.id}/reports`),
    enabled: !!workspace,
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">MEASURE WHAT MATTERS</span>
          <h1>
            Analytics<span className="accent">.</span>
          </h1>
          <p className="muted">
            A clear read on delivery across this workspace.
          </p>
        </div>
      </div>
      <ErrorMessage error={q.error || reports.error} />
      <div className="stat-grid">
        {[
          ["Tasks", q.data?.tasksTotal || 0],
          ["Completed", q.data?.completed || 0],
          ["Overdue", q.data?.overdue || 0],
          ["Completion", `${q.data?.completionRate || 0}%`],
        ].map(([label, value]) => (
          <section className="stat-card" key={String(label)}>
            <span>{label}</span>
            <strong>{value}</strong>
          </section>
        ))}
      </div>
      <section className="panel planning-panel">
        <h2>Task status</h2>
        {Object.entries(q.data?.byStatus || {}).map(([status, count]) => (
          <div className="metric-row" key={status}>
            <span>{status.replace("_", " ")}</span>
            <span className="metric-track">
              <i
                style={{
                  width: `${q.data?.tasksTotal ? (Number(count) / q.data.tasksTotal) * 100 : 0}%`,
                }}
              />
            </span>
            <strong>{count}</strong>
          </div>
        ))}
      </section>
      <TeamBalance />
      <Achievements />
      <Templates />
      <section className="panel planning-panel">
        <h2>Project report</h2>
        {reports.data?.map((r) => (
          <div className="metric-row" key={r.id}>
            <span>{r.name}</span>
            <span>
              {r.done}/{r.total} done
            </span>
            <strong>{r.overdue ? `${r.overdue} overdue` : ""}</strong>
          </div>
        ))}
      </section>
    </>
  );
}
type Plan = {
  project: { id: string; name: string; dueDate: string | null };
  tasks: {
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
  }[];
  milestones: {
    id: string;
    name: string;
    dueDate: string | null;
    status: string;
  }[];
};
type Milestone = {
  id: string;
  name: string;
  dueDate: string | null;
  status: string;
};
export function PlanningPanel({
  base,
  readOnly,
}: {
  base: string;
  readOnly: boolean;
}) {
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["planning", base],
    queryFn: () => api<Plan>(`${base}/planning`),
  });
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const add = useMutation({
    mutationFn: () =>
      api<Milestone>(`${base}/milestones`, {
        method: "POST",
        body: JSON.stringify({
          name,
          dueDate: due ? new Date(due).toISOString() : null,
        }),
      }),
    onSuccess: () => {
      setName("");
      setDue("");
      void client.invalidateQueries({ queryKey: ["planning", base] });
    },
  });
  const range = [
    ...(q.data?.tasks || []).map((t) => ({
      id: t.id,
      name: t.title,
      dueDate: t.dueDate,
      status: t.status,
      type: "Task",
    })),
    ...(q.data?.milestones || []).map((m) => ({ ...m, type: "Milestone" })),
  ].sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  return (
    <>
      <section className="panel planning-panel">
        <div className="panel-heading">
          <div>
            <h2>Calendar & timeline</h2>
            <p className="muted">
              Scheduled tasks and milestones, ordered by due date.
            </p>
          </div>
        </div>
        <div className="timeline">
          {range.map((item) => (
            <div className="timeline-row" key={item.type + item.id}>
              <span className={`timeline-dot ${item.type.toLowerCase()}`} />
              <div>
                <strong>{item.name}</strong>
                <small>
                  {item.type} · {item.status.toLowerCase()}
                </small>
              </div>
              <time>
                {item.dueDate
                  ? new Date(item.dueDate).toLocaleDateString()
                  : "Unscheduled"}
              </time>
            </div>
          ))}
          {range.length === 0 && (
            <p className="muted">
              Add due dates to tasks or create a milestone.
            </p>
          )}
        </div>
      </section>
      <section className="panel planning-panel">
        <h2>Milestones</h2>
        <ErrorMessage error={q.error || add.error} />
        {q.data?.milestones.map((m) => (
          <div className="metric-row" key={m.id}>
            <span>{m.name}</span>
            <span>
              {m.dueDate ? new Date(m.dueDate).toLocaleDateString() : "No date"}
            </span>
            <strong>{m.status}</strong>
          </div>
        ))}
        {!readOnly && (
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <label>
              Milestone
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={120}
              />
            </label>
            <label>
              Due date
              <input
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
            <Button disabled={add.isPending}>Add milestone</Button>
          </form>
        )}
      </section>
    </>
  );
}
export function Documents({
  base,
  readOnly,
}: {
  base: string;
  readOnly: boolean;
}) {
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["documents", base],
    queryFn: () =>
      api<{ id: string; title: string; content: string }[]>(
        `${base}/documents`,
      ),
  });
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () =>
      api(`${base}/documents`, {
        method: "POST",
        body: JSON.stringify({ title, content }),
      }),
    onSuccess: () => {
      setTitle("");
      setContent("");
      void client.invalidateQueries({ queryKey: ["documents", base] });
    },
  });
  return (
    <section className="panel planning-panel">
      <h2>Project documents</h2>
      <ErrorMessage error={q.error || save.error} />
      {q.data?.map((d) => (
        <article className="document-card" key={d.id}>
          <button onClick={() => setOpen(open === d.id ? null : d.id)}>
            <strong>{d.title}</strong>
            <small>{open === d.id ? "Hide" : "Read document"}</small>
          </button>
          {open === d.id && <pre>{d.content || "Empty document"}</pre>}
        </article>
      ))}
      {!readOnly && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <label>
            Document title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={160}
            />
          </label>
          <label>
            Markdown content
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={4}
              maxLength={100000}
            />
          </label>
          <Button disabled={save.isPending}>Create document</Button>
        </form>
      )}
    </section>
  );
}
