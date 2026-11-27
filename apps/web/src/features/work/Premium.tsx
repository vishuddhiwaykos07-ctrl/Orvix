import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useWorkspace } from "./WorkspaceContext";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../../components/common";
export function TeamBalance() {
  const { workspace } = useWorkspace();
  const q = useQuery({
    queryKey: ["team-balance", workspace?.id],
    queryFn: () =>
      api<
        {
          id: string;
          name: string;
          role: string;
          active: number;
          done: number;
        }[]
      >(`/workspaces/${workspace!.id}/team-balance`),
    enabled: !!workspace,
  });
  return (
    <section className="panel planning-panel">
      <h2>Team balance</h2>
      <ErrorMessage error={q.error} />
      {q.data?.map((m) => (
        <div className="metric-row" key={m.id}>
          <span>
            {m.name}
            <small>{m.role.toLowerCase()}</small>
          </span>
          <span>{m.active} active</span>
          <strong>{m.done} done</strong>
        </div>
      ))}
    </section>
  );
}
export function Achievements() {
  const { workspace } = useWorkspace();
  const q = useQuery({
    queryKey: ["achievements", workspace?.id],
    queryFn: () =>
      api<{
        items: {
          key: string;
          label: string;
          earned: boolean;
          detail: string;
        }[];
      }>(`/workspaces/${workspace!.id}/achievements`),
    enabled: !!workspace,
  });
  return (
    <section className="panel planning-panel">
      <h2>Achievements</h2>
      <div className="achievement-grid">
        {q.data?.items.map((a) => (
          <article
            className={a.earned ? "achievement earned" : "achievement"}
            key={a.key}
          >
            <strong>
              {a.earned ? "★" : "○"} {a.label}
            </strong>
            <small>{a.detail}</small>
          </article>
        ))}
      </div>
    </section>
  );
}
export function Templates() {
  const { workspace } = useWorkspace();
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["templates", workspace?.id],
    queryFn: () =>
      api<
        {
          id: string;
          name: string;
          description: string;
          tasks: { title: string }[];
        }[]
      >(`/workspaces/${workspace!.id}/templates`),
    enabled: !!workspace,
  });
  const [name, setName] = useState("");
  const [taskList, setTaskList] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api(`/workspaces/${workspace!.id}/templates`, {
        method: "POST",
        body: JSON.stringify({
          name,
          description: "Reusable project starter",
          tasks: taskList
            .split("\n")
            .filter(Boolean)
            .map((title) => ({ title })),
        }),
      }),
    onSuccess: () => {
      setName("");
      setTaskList("");
      void client.invalidateQueries({ queryKey: ["templates", workspace?.id] });
    },
  });
  return (
    <section className="panel planning-panel">
      <h2>Templates</h2>
      <ErrorMessage error={q.error || save.error} />
      {q.data?.map((t) => (
        <div className="metric-row" key={t.id}>
          <span>
            {t.name}
            <small>{t.tasks.length} starter tasks</small>
          </span>
          <span>{t.description}</span>
        </div>
      ))}
      {workspace?.role !== "GUEST" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <label>
            Template name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label>
            Starter tasks
            <textarea
              value={taskList}
              onChange={(e) => setTaskList(e.target.value)}
              placeholder="One task per line"
              rows={3}
            />
          </label>
          <Button disabled={save.isPending}>Save template</Button>
        </form>
      )}
    </section>
  );
}
export function Pulse({ base }: { base: string }) {
  const { workspace } = useWorkspace();
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["pulse", base],
    queryFn: () =>
      api<{
        project: { name: string; githubUrl: string };
        health: string;
        completionRate: number;
        overdue: number;
      }>(`${base}/pulse`),
  });
  const [github, setGithub] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api(`${base}/integration`, {
        method: "PATCH",
        body: JSON.stringify({ githubUrl: github }),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["pulse", base] }),
  });
  return (
    <section className="panel planning-panel">
      <div className="panel-heading">
        <h2>Project Pulse</h2>
        <span className="pill subtle">{q.data?.health || "Loading"}</span>
      </div>
      <ErrorMessage error={q.error || save.error} />
      {q.data && (
        <>
          <p className="muted">
            {q.data.completionRate}% complete · {q.data.overdue} overdue
          </p>
          {q.data.project.githubUrl && (
            <a
              className="text-link"
              href={q.data.project.githubUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open GitHub repository ↗
            </a>
          )}
          {workspace?.role !== "GUEST" &&
            (workspace?.role === "OWNER" || workspace?.role === "ADMIN") && (
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  save.mutate();
                }}
              >
                <label>
                  GitHub repository URL
                  <input
                    type="url"
                    placeholder={
                      q.data.project.githubUrl || "https://github.com/org/repo"
                    }
                    value={github}
                    onChange={(e) => setGithub(e.target.value)}
                  />
                </label>
                <Button disabled={save.isPending}>Save link</Button>
              </form>
            )}
        </>
      )}
    </section>
  );
}
export function FocusMode({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  return (
    <div className="focus-overlay">
      <div className="focus-card">
        <span className="eyebrow">FOCUS MODE</span>
        <h2>{title}</h2>
        <p className="muted">One task. One clear next step.</p>
        <Button onClick={onClose}>Exit focus mode</Button>
      </div>
    </div>
  );
}
