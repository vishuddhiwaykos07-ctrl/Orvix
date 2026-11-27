import { z } from "zod";
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1).max(128),
});
export const registerSchema = loginSchema.extend({
  name: z.string().trim().min(2).max(80),
  password: z.string().min(12, "Use at least 12 characters").max(128),
});
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  bio: z.string().trim().max(500),
  skills: z.array(z.string().trim().min(1).max(40)).max(15),
  avatarUrl: z.union([
    z.literal(""),
    z
      .string()
      .url()
      .max(2048)
      .refine((v) => v.startsWith("https://"), "Use an HTTPS image URL"),
  ]),
  theme: z.enum(["light", "dark", "system"]),
});
export type ProfileInput = z.infer<typeof profileSchema>;
export type PublicUser = ProfileInput & {
  id: string;
  email: string;
  createdAt: string;
};
export type Dashboard = {
  workspace: { name: string; role: string };
  stats: { label: string; value: number }[];
  activity: { id: string; action: string; createdAt: string }[];
};
export const statuses = ["BACKLOG", "TODO", "IN_PROGRESS", "DONE"] as const;
export const priorities = ["URGENT", "HIGH", "MEDIUM", "LOW"] as const;
export const roles = ["OWNER", "ADMIN", "MEMBER", "GUEST"] as const;
const dateValue = z.union([z.string().datetime(), z.null()]);
export const workspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
});
export const projectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().max(5000).default(""),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#6366f1"),
  status: z.enum(["ACTIVE", "ON_HOLD", "COMPLETED"]).default("ACTIVE"),
  dueDate: dateValue.default(null),
  archived: z.boolean().default(false),
});
export const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000).default(""),
  status: z.enum(statuses).default("TODO"),
  priority: z.enum(priorities).default("MEDIUM"),
  dueDate: dateValue.default(null),
  labels: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  assigneeIds: z.array(z.string().min(1)).max(30).default([]),
  parentId: z.string().min(1).nullable().default(null),
});
export const commentSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});
// PATCH must never apply create-time defaults to omitted fields.
export const taskPatchSchema = taskSchema
  .extend({
    description: taskSchema.shape.description.removeDefault(),
    status: taskSchema.shape.status.removeDefault(),
    priority: taskSchema.shape.priority.removeDefault(),
    dueDate: taskSchema.shape.dueDate.removeDefault(),
    labels: taskSchema.shape.labels.removeDefault(),
    assigneeIds: taskSchema.shape.assigneeIds.removeDefault(),
    parentId: taskSchema.shape.parentId.removeDefault(),
  })
  .partial();
export const projectPatchSchema = projectSchema
  .extend({
    description: projectSchema.shape.description.removeDefault(),
    color: projectSchema.shape.color.removeDefault(),
    status: projectSchema.shape.status.removeDefault(),
    dueDate: projectSchema.shape.dueDate.removeDefault(),
    archived: projectSchema.shape.archived.removeDefault(),
  })
  .partial();
export type WorkspaceSummary = {
  id: string;
  name: string;
  role: (typeof roles)[number];
};
export type Member = {
  userId: string;
  role: (typeof roles)[number];
  user: { id: string; name: string; email: string; avatarUrl: string };
};
export type ProjectInput = z.infer<typeof projectSchema>;
export type ProjectRecord = ProjectInput & {
  id: string;
  ownerId: string;
  workspaceId: string;
  createdAt: string;
  _count: { tasks: number };
  completedTasks: number;
};
export type TaskInput = z.infer<typeof taskSchema>;
export type TaskRecord = Omit<TaskInput, "assigneeIds"> & {
  id: string;
  projectId: string;
  createdAt: string;
  assignees: {
    userId: string;
    user: { id: string; name: string; avatarUrl: string };
  }[];
  _count: { comments: number; subtasks: number };
};
export type CommentRecord = {
  id: string;
  body: string;
  authorId: string;
  createdAt: string;
  author: { id: string; name: string; avatarUrl: string };
};
