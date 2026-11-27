import { useState, useEffect } from "react";
import { Discussion } from "./Collaboration";
import type { ReactNode } from "react";
import { Link, useParams, useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  useDraggable,
  useDroppable,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  LayoutGrid,
  List,
  Plus,
  MessageSquare,
} from "lucide-react";
import { statuses, priorities } from "@git/shared";
import type { TaskRecord, Member, ProjectRecord } from "@git/shared";
import { api } from "../../lib/api";
import { useWorkspace } from "./WorkspaceContext";
import { ProjectForm } from "./Projects";
import { TaskEditor, statusNames } from "./TaskEditor";
import { Modal } from "./Modal";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../../components/common";
import { PlanningPanel, Documents } from "./Planning";
import { Pulse, FocusMode } from "./Premium";
function Column({
  status,
  count,
  children,
}: {
  status: string;
  count: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      className={`kanban-column ${isOver ? "drag-over" : ""}`}
      aria-label={statusNames[status]}
    >
      <header>
        <span className={`status-dot status-${status}`} />
        <h2>{statusNames[status]}</h2>
        <span>{count}</span>
      </header>
      <div className="column-cards">{children}</div>
    </section>
  );
}
function Card({
  task,
  open,
  disabled,
  focus,
}: {
  task: TaskRecord;
  open: () => void;
  disabled: boolean;
  focus: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: task.id, disabled });
  return (
    <article
      ref={setNodeRef}
      className={`task-card ${isDragging ? "dragging" : ""}`}
      style={{ transform: CSS.Translate.toString(transform) }}
    >
      <div className="task-topline">
        <span className={`priority priority-${task.priority}`}>
          {task.priority.toLowerCase()}
        </span>
        {!disabled && (
          <button
            className="drag-handle"
            aria-label={`Move ${task.title}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical size={17} />
          </button>
        )}
      </div>
      <button className="task-title" onClick={open}>
        {task.title}
      </button>
      {!disabled && (
        <button className="text-link focus-link" onClick={focus}>
          Focus
        </button>
      )}
      {task.parentId && <span className="task-sub-label">Subtask</span>}
      <div className="task-labels">
        {task.labels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="task-footer">
        <span
          className={
            task.dueDate &&
            task.status !== "DONE" &&
            new Date(task.dueDate) < new Date()
              ? "overdue"
              : ""
          }
        >
          {task.dueDate
            ? new Date(task.dueDate).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })
            : "No due date"}
        </span>
        <span className="task-comments">
          <MessageSquare size={13} />
          {task._count.comments}
        </span>
        <div className="avatar-stack">
          {task.assignees.slice(0, 3).map((a) => (
            <span className="avatar" title={a.user.name} key={a.userId}>
              {a.user.name.slice(0, 2).toUpperCase()}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
export function ProjectBoard({ userId }: { userId: string }) {
  const { pid } = useParams();
  const { workspace } = useWorkspace(),
    client = useQueryClient(),
    navigate = useNavigate();
  const [view, setView] = useState<"board" | "list">("board"),
    [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [priority, setPriority] = useState(""),
    [assignee, setAssignee] = useState(""),
    [sort, setSort] = useState("newest"),
    [page, setPage] = useState(1),
    [focus, setFocus] = useState<string | null>(null);
  const [editor, setEditor] = useState<{
      task?: TaskRecord;
      parentId?: string;
    } | null>(null),
    [settings, setSettings] = useState(false),
    [deleting, setDeleting] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const base = `/workspaces/${workspace?.id}/projects/${pid}`,
    tasksPath = `${base}/tasks`;
  const projects = useQuery({
    queryKey: ["projects", workspace?.id],
    queryFn: () =>
      api<ProjectRecord[]>(`/workspaces/${workspace!.id}/projects`),
    enabled: !!workspace,
  });
  const project = projects.data?.find((p) => p.id === pid);
  const params = new URLSearchParams({
    q,
    sort,
    page: String(page),
    ...(status ? { status } : {}),
    ...(priority ? { priority } : {}),
    ...(assignee ? { assignee } : {}),
  });
  const tasks = useQuery({
    queryKey: ["tasks", workspace?.id, pid, params.toString()],
    queryFn: () =>
      api<{
        items: TaskRecord[];
        total: number;
        page: number;
        pageSize: number;
      }>(`${tasksPath}?${params}`),
    enabled: !!project,
  });
  const members = useQuery({
    queryKey: ["members", workspace?.id],
    queryFn: () => api<Member[]>(`/workspaces/${workspace!.id}/members`),
    enabled: !!workspace,
  });
  const refresh = () => {
    void client.invalidateQueries({
      predicate: (q) =>
        ["tasks", "projects", "dashboard"].includes(String(q.queryKey[0])),
    });
  };
  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`${tasksPath}/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: refresh,
  });
  const projectChange = useMutation({
    mutationFn: (method: "PATCH" | "DELETE") =>
      api(base, {
        method,
        ...(method === "PATCH"
          ? { body: JSON.stringify({ archived: !project?.archived }) }
          : {}),
      }),
    onSuccess: (_, method) => {
      refresh();
      if (method === "DELETE") navigate("/projects");
    },
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const readOnly = workspace?.role === "GUEST" || !!project?.archived;
  const manager =
    workspace?.role !== "GUEST" &&
    (workspace?.role === "OWNER" ||
      workspace?.role === "ADMIN" ||
      project?.ownerId === userId);
  if (projects.isPending) return <div className="skeleton" />;
  if (!project)
    return (
      <section className="panel">
        <h2>Project unavailable</h2>
        <ErrorMessage error={projects.error} />
        <Link to="/projects" className="text-link">
          Back to projects
        </Link>
      </section>
    );
  const items = tasks.data?.items || [];
  return (
    <>
      <Link to="/projects" className="text-link">
        All projects
      </Link>
      <div className="page-heading project-heading">
        <div>
          <span className="eyebrow">
            {project.status.replaceAll("_", " ")}
            {project.archived ? " · ARCHIVED" : ""}
          </span>
          <h1>{project.name}</h1>
          <p className="muted">
            {project.description || "Your team’s next chapter."}
          </p>
        </div>
        <div className="work-actions">
          {manager && (
            <Button variant="outline" onClick={() => setSettings(true)}>
              Project settings
            </Button>
          )}
          {!readOnly && (
            <Button onClick={() => setEditor({})}>
              <Plus size={17} /> New task
            </Button>
          )}
        </div>
      </div>
      <div className="project-summary">
        <span>
          {project.completedTasks} of {project._count.tasks} tasks done
        </span>
        <div className="progress">
          <span
            style={{
              width: `${project._count.tasks ? (100 * project.completedTasks) / project._count.tasks : 0}%`,
            }}
          />
        </div>
        {manager && (
          <>
            <Button
              variant="ghost"
              disabled={projectChange.isPending}
              onClick={() => projectChange.mutate("PATCH")}
            >
              {project.archived ? "Restore project" : "Archive project"}
            </Button>
            <Button variant="ghost" onClick={() => setDeleting(true)}>
              Delete project
            </Button>
          </>
        )}
      </div>
      <div className="work-toolbar">
        <div className="view-switch">
          <Button
            variant={view === "board" ? "default" : "ghost"}
            onClick={() => setView("board")}
            aria-pressed={view === "board"}
          >
            <LayoutGrid size={16} /> Board
          </Button>
          <Button
            variant={view === "list" ? "default" : "ghost"}
            onClick={() => setView("list")}
            aria-pressed={view === "list"}
          >
            <List size={16} /> List
          </Button>
        </div>
        <input
          aria-label="Search tasks"
          placeholder="Search tasks or labels…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Filter status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {statusNames[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter priority"
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All priorities</option>
          {priorities.map((p) => (
            <option key={p} value={p}>
              {p.toLowerCase()}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter assignee"
          value={assignee}
          onChange={(e) => {
            setAssignee(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Anyone</option>
          {members.data?.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.user.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort tasks"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="due">Due date</option>
          <option value="title">Title A–Z</option>
        </select>
      </div>
      <ErrorMessage
        error={
          tasks.error || members.error || move.error || projectChange.error
        }
      />
      {move.isPending && <p role="status">Saving status…</p>}
      {tasks.isPending ? (
        <div className="skeleton" />
      ) : view === "board" ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) => {
            if (
              over &&
              statuses.includes(String(over.id) as (typeof statuses)[number]) &&
              !move.isPending
            ) {
              const task = items.find((t) => t.id === active.id);
              if (task && task.status !== over.id)
                move.mutate({ id: task.id, status: String(over.id) });
            }
          }}
        >
          <div className="kanban-board">
            {statuses.map((s) => (
              <Column
                key={s}
                status={s}
                count={items.filter((t) => t.status === s).length}
              >
                {items
                  .filter((t) => t.status === s)
                  .map((t) => (
                    <Card
                      key={t.id}
                      task={t}
                      disabled={readOnly || move.isPending}
                      open={() => setEditor({ task: t })}
                      focus={() => setFocus(t.title)}
                    />
                  ))}
                {!items.some((t) => t.status === s) && (
                  <p className="column-empty">No tasks here</p>
                )}
              </Column>
            ))}
          </div>
        </DndContext>
      ) : (
        <div className="task-table-wrap">
          <table className="task-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Assignees</th>
                <th>Due date</th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id}>
                  <td>
                    <button
                      className="task-title"
                      onClick={() => setEditor({ task: t })}
                    >
                      {t.title}
                    </button>
                    {t.parentId && <small className="muted">Subtask</small>}
                  </td>
                  <td>
                    <select
                      aria-label={`Status for ${t.title}`}
                      value={t.status}
                      disabled={readOnly || move.isPending}
                      onChange={(e) =>
                        move.mutate({ id: t.id, status: e.target.value })
                      }
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {statusNames[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <span className={`priority priority-${t.priority}`}>
                      {t.priority.toLowerCase()}
                    </span>
                  </td>
                  <td>
                    {t.assignees.map((a) => a.user.name).join(", ") ||
                      "Unassigned"}
                  </td>
                  <td>
                    {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!items.length && (
            <p className="work-empty">No tasks match these filters.</p>
          )}
        </div>
      )}
      <div className="pagination">
        <span>
          {tasks.data?.total || 0} matching tasks · up to 50 per page
          {view === "board" ? " · column counts reflect this page" : ""}
        </span>
        <Button
          variant="outline"
          disabled={page === 1}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </Button>
        <span>Page {page}</span>
        <Button
          variant="outline"
          disabled={page * 50 >= (tasks.data?.total || 0)}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>
      <Discussion base={base} readOnly={readOnly} />
      <Pulse base={base} />
      <PlanningPanel base={base} readOnly={readOnly} />
      <Documents base={base} readOnly={readOnly} />
      {editor && (
        <TaskEditor
          key={
            editor.task
              ? `task-${editor.task.id}`
              : `new-${editor.parentId || "root"}`
          }
          base={tasksPath}
          task={editor.task}
          parentId={editor.parentId}
          members={members.data || []}
          userId={userId}
          readOnly={readOnly}
          admin={workspace?.role === "OWNER" || workspace?.role === "ADMIN"}
          close={() => setEditor(null)}
          onSubtask={(id) => setEditor({ parentId: id })}
        />
      )}
      {focus && <FocusMode title={focus} onClose={() => setFocus(null)} />}
      {settings && (
        <ProjectForm project={project} close={() => setSettings(false)} />
      )}
      {deleting && (
        <Modal title="Delete project?" close={() => setDeleting(false)}>
          <p>
            This permanently deletes this project, all tasks, subtasks, and
            comments.
          </p>
          <ErrorMessage error={projectChange.error} />
          <div className="form-footer">
            <Button variant="outline" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button
              disabled={projectChange.isPending}
              onClick={() => projectChange.mutate("DELETE")}
            >
              Confirm delete project
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
