import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProjectRecord } from "@git/shared";
import { FolderKanban, Plus } from "lucide-react";
import { api } from "../../lib/api";
import { useWorkspace } from "./WorkspaceContext";
import { Modal } from "./Modal";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../../components/common";
export function ProjectForm({
  project,
  close,
}: {
  project?: ProjectRecord;
  close: () => void;
}) {
  const { workspace } = useWorkspace(),
    client = useQueryClient();
  const save = useMutation({
    mutationFn: (input: object) =>
      api(
        `/workspaces/${workspace!.id}/projects${project ? `/${project.id}` : ""}`,
        { method: project ? "PATCH" : "POST", body: JSON.stringify(input) },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["projects"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      close();
    },
  });
  return (
    <Modal title={project ? "Project settings" : "New project"} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save.mutate({
            name: f.get("name"),
            description: f.get("description"),
            color: f.get("color"),
            status: f.get("status"),
            dueDate: f.get("dueDate")
              ? new Date(String(f.get("dueDate"))).toISOString()
              : null,
          });
        }}
      >
        <label>
          Project name
          <input
            name="name"
            defaultValue={project?.name}
            required
            minLength={2}
            maxLength={120}
            autoFocus
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            defaultValue={project?.description}
            rows={3}
            maxLength={5000}
          />
        </label>
        <div className="form-grid">
          <label>
            Color
            <input
              type="color"
              name="color"
              defaultValue={project?.color || "#6366f1"}
            />
          </label>
          <label>
            Status
            <select name="status" defaultValue={project?.status || "ACTIVE"}>
              <option value="ACTIVE">Active</option>
              <option value="ON_HOLD">On hold</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </label>
          <label>
            Due date
            <input
              type="date"
              name="dueDate"
              defaultValue={project?.dueDate?.slice(0, 10)}
            />
          </label>
        </div>
        <ErrorMessage error={save.error} />
        <Button disabled={save.isPending}>
          {project ? "Save project" : "Create project"}
        </Button>
      </form>
    </Modal>
  );
}
export function Projects() {
  const { workspace, error, pending } = useWorkspace();
  const [create, setCreate] = useState(false),
    [search, setSearch] = useState(""),
    [archived, setArchived] = useState(false);
  const query = useQuery({
    queryKey: ["projects", workspace?.id],
    queryFn: () =>
      api<ProjectRecord[]>(`/workspaces/${workspace!.id}/projects`),
    enabled: !!workspace,
  });
  const projects =
    query.data?.filter(
      (p) =>
        p.archived === archived &&
        p.name.toLowerCase().includes(search.toLowerCase()),
    ) || [];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">IDEAS INTO ACTION</span>
          <h1>
            Projects<span className="accent">.</span>
          </h1>
          <p className="muted">
            A shared direction for everything your team is building.
          </p>
        </div>
        {workspace && workspace.role !== "GUEST" && (
          <Button onClick={() => setCreate(true)}>
            <Plus size={17} /> New project
          </Button>
        )}
      </div>
      <div className="work-toolbar">
        <input
          aria-label="Search projects"
          placeholder="Search projects…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Project archive filter"
          value={String(archived)}
          onChange={(e) => setArchived(e.target.value === "true")}
        >
          <option value="false">Current projects</option>
          <option value="true">Archived projects</option>
        </select>
      </div>
      <ErrorMessage error={error || query.error} />
      {pending || query.isPending ? (
        <div className="skeleton" aria-label="Loading projects" />
      ) : projects.length ? (
        <div className="projects-grid">
          {projects.map((p) => (
            <Link
              className="panel project-card"
              to={`/projects/${p.id}`}
              key={p.id}
            >
              <span className="project-symbol" style={{ background: p.color }}>
                <FolderKanban size={22} />
              </span>
              <span className="pill subtle">
                {p.status.replaceAll("_", " ").toLowerCase()}
              </span>
              <h2>{p.name}</h2>
              <p className="muted">
                {p.description || "A fresh space for your next great idea."}
              </p>
              <div className="progress">
                <span
                  style={{
                    width: `${p._count.tasks ? (100 * p.completedTasks) / p._count.tasks : 0}%`,
                    background: p.color,
                  }}
                />
              </div>
              <div className="project-meta">
                <span>
                  {p.completedTasks} / {p._count.tasks} tasks complete
                </span>
                <span>
                  {p.dueDate
                    ? new Date(p.dueDate).toLocaleDateString()
                    : "No due date"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="panel work-empty">
          <FolderKanban size={36} />
          <h2>
            {search
              ? "No projects match your search"
              : archived
                ? "No archived projects"
                : "Your next project starts here"}
          </h2>
          <p className="muted">
            {search
              ? "Try another name."
              : "Create a project, break it into tasks, and build it together."}
          </p>
        </div>
      )}
      {create && <ProjectForm close={() => setCreate(false)} />}
    </>
  );
}
