CREATE TABLE "Project" (
 "id" TEXT PRIMARY KEY, "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "ownerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "name" TEXT NOT NULL, "description" TEXT NOT NULL DEFAULT '', "color" TEXT NOT NULL DEFAULT '#6366f1',
 "status" TEXT NOT NULL DEFAULT 'ACTIVE', "dueDate" TIMESTAMP(3), "archived" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "Project_status_check" CHECK ("status" IN ('ACTIVE','ON_HOLD','COMPLETED'))
);
CREATE TABLE "Task" (
 "id" TEXT PRIMARY KEY, "projectId" TEXT NOT NULL REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "title" TEXT NOT NULL, "description" TEXT NOT NULL DEFAULT '', "status" TEXT NOT NULL DEFAULT 'TODO',
 "priority" TEXT NOT NULL DEFAULT 'MEDIUM', "dueDate" TIMESTAMP(3), "labels" TEXT[] DEFAULT ARRAY[]::TEXT[],
 "parentId" TEXT REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "Task_status_check" CHECK ("status" IN ('BACKLOG','TODO','IN_PROGRESS','DONE')),
 CONSTRAINT "Task_priority_check" CHECK ("priority" IN ('URGENT','HIGH','MEDIUM','LOW'))
);
CREATE TABLE "TaskAssignee" (
 "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 PRIMARY KEY ("taskId","userId")
);
CREATE TABLE "Comment" (
 "id" TEXT PRIMARY KEY, "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "body" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Project_workspaceId_createdAt_idx" ON "Project"("workspaceId","createdAt");
CREATE INDEX "Task_projectId_status_idx" ON "Task"("projectId","status");
CREATE INDEX "Task_parentId_idx" ON "Task"("parentId");
CREATE INDEX "TaskAssignee_userId_idx" ON "TaskAssignee"("userId");
CREATE INDEX "Comment_taskId_createdAt_idx" ON "Comment"("taskId","createdAt");
