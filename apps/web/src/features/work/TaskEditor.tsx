import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { priorities, statuses } from "@git/shared";
import type { TaskRecord, Member, CommentRecord } from "@git/shared";
import { api } from "../../lib/api";
import { Modal } from "./Modal";
import { Button } from "../../components/ui/button";
import { ErrorMessage } from "../../components/common";
import { Attachments } from "./Collaboration";
export const statusNames: Record<string, string> = {
  BACKLOG: "Backlog",
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};
export function TaskEditor({
  base,
  task,
  parentId,
  members,
  userId,
  readOnly,
  admin,
  close,
  onSubtask,
}: {
  base: string;
  task?: TaskRecord;
  parentId?: string;
  members: Member[];
  userId: string;
  readOnly: boolean;
  admin: boolean;
  close: () => void;
  onSubtask: (id: string) => void;
}) {
  const client = useQueryClient();
  const [deleting, setDeleting] = useState(false),
    [comment, setComment] = useState(""),
    [editing, setEditing] = useState<string | null>(null);
  const [assignees, setAssignees] = useState(
    task?.assignees.map((a) => a.userId) || [],
  );
  const comments = useQuery({
    queryKey: ["comments", task?.id],
    queryFn: () => api<CommentRecord[]>(`${base}/${task!.id}/comments`),
    enabled: !!task,
  });
  const refresh = () => {
    void client.invalidateQueries({
      predicate: (q) =>
        ["tasks", "projects", "dashboard", "comments"].includes(
          String(q.queryKey[0]),
        ),
    });
  };
  const save = useMutation({
    mutationFn: (body: object) =>
      api(`${base}${task ? `/${task.id}` : ""}`, {
        method: task ? "PATCH" : "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      refresh();
      close();
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`${base}/${task!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      close();
    },
  });
  const post = useMutation({
    mutationFn: (input: { method: string; id?: string }) =>
      api(`${base}/${task!.id}/comments${input.id ? `/${input.id}` : ""}`, {
        method: input.method,
        ...(input.method === "DELETE"
          ? {}
          : { body: JSON.stringify({ body: comment }) }),
      }),
    onSuccess: () => {
      setComment("");
      setEditing(null);
      refresh();
    },
  });
  return (
    <Modal
      title={task ? "Task details" : parentId ? "New subtask" : "New task"}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save.mutate({
            title: f.get("title"),
            description: f.get("description"),
            status: f.get("status"),
            priority: f.get("priority"),
            dueDate: f.get("dueDate")
              ? new Date(String(f.get("dueDate"))).toISOString()
              : null,
            labels: String(f.get("labels") || "")
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean),
            assigneeIds: assignees,
            parentId: task?.parentId || parentId || null,
          });
        }}
      >
        <fieldset disabled={readOnly || save.isPending}>
          <label>
            Task title
            <input
              name="title"
              required
              maxLength={200}
              defaultValue={task?.title}
              autoFocus
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              maxLength={10000}
              rows={4}
              defaultValue={task?.description}
            />
          </label>
          <div className="form-grid">
            <label>
              Status
              <select
                aria-label="Status"
                name="status"
                defaultValue={task?.status || "TODO"}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {statusNames[s]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                aria-label="Priority"
                name="priority"
                defaultValue={task?.priority || "MEDIUM"}
              >
                {priorities.map((p) => (
                  <option key={p} value={p}>
                    {p.toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Due date
              <input
                type="date"
                name="dueDate"
                defaultValue={task?.dueDate?.slice(0, 10)}
              />
            </label>
            <label>
              Labels
              <input
                name="labels"
                defaultValue={task?.labels.join(", ")}
                placeholder="design, frontend"
              />
            </label>
          </div>
          <fieldset className="assignee-picker">
            <legend>Assignees</legend>
            {members
              .filter((m) => m.role !== "GUEST")
              .map((m) => (
                <label key={m.userId}>
                  <input
                    type="checkbox"
                    checked={assignees.includes(m.userId)}
                    onChange={(e) =>
                      setAssignees((ids) =>
                        e.target.checked
                          ? [...ids, m.userId]
                          : ids.filter((id) => id !== m.userId),
                      )
                    }
                  />
                  {m.user.name}
                </label>
              ))}
          </fieldset>
        </fieldset>
        <ErrorMessage error={save.error || remove.error} />
        {!readOnly && (
          <div className="form-footer">
            {task ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDeleting(true)}
              >
                Delete task
              </Button>
            ) : (
              <span>
                {parentId
                  ? "This task will be linked to its parent."
                  : "Keep it specific and actionable."}
              </span>
            )}
            <Button disabled={save.isPending}>Save task</Button>
          </div>
        )}
      </form>
      {task && !task.parentId && !readOnly && (
        <Button
          className="subtask-button"
          variant="outline"
          onClick={() => onSubtask(task.id)}
        >
          Add subtask
        </Button>
      )}
      {task && (
        <section className="comments-section">
          <h3>Discussion</h3>
          <ErrorMessage error={comments.error || post.error} />
          {comments.data?.length === 0 && (
            <p className="muted">No comments yet. Start the conversation.</p>
          )}
          {comments.data?.map((c) => (
            <article className="comment" key={c.id}>
              <div className="panel-heading">
                <strong>{c.author.name}</strong>
                <small>{new Date(c.createdAt).toLocaleString()}</small>
              </div>
              <p>{c.body}</p>
              {!readOnly && (admin || c.authorId === userId) && (
                <div className="comment-actions">
                  <button
                    onClick={() => {
                      setEditing(c.id);
                      setComment(c.body);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    disabled={post.isPending}
                    onClick={() => post.mutate({ method: "DELETE", id: c.id })}
                  >
                    Delete
                  </button>
                </div>
              )}
            </article>
          ))}
          {!readOnly && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                post.mutate({
                  method: editing ? "PATCH" : "POST",
                  id: editing || undefined,
                });
              }}
            >
              <label>
                {editing ? "Edit comment" : "Add a comment"}
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  required
                  maxLength={5000}
                  rows={3}
                />
              </label>
              <div className="work-actions">
                {editing && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setEditing(null);
                      setComment("");
                    }}
                  >
                    Cancel edit
                  </Button>
                )}
                <Button disabled={post.isPending}>
                  {editing ? "Save comment" : "Post comment"}
                </Button>
              </div>
            </form>
          )}
        </section>
      )}
      {task && (
        <Attachments
          base={`${base}/${task.id}/attachments`}
          readOnly={readOnly}
          admin={admin}
          userId={userId}
        />
      )}
      {deleting && (
        <div className="delete-confirm" role="alert">
          <p>Delete this task, its subtasks, and comments permanently?</p>
          <div className="work-actions">
            <Button variant="outline" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button disabled={remove.isPending} onClick={() => remove.mutate()}>
              Confirm delete
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
