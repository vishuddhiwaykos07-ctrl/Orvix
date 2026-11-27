CREATE TABLE "Milestone" (
  "id" text NOT NULL, "projectId" text NOT NULL, "name" text NOT NULL,
  "description" text NOT NULL DEFAULT '', "dueDate" timestamp(3), "status" text NOT NULL DEFAULT 'OPEN',
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id"), CONSTRAINT "Milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Milestone_projectId_dueDate_idx" ON "Milestone"("projectId","dueDate");
CREATE TABLE "TaskDependency" (
  "taskId" text NOT NULL, "dependsOnId" text NOT NULL, "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskDependency_pkey" PRIMARY KEY ("taskId","dependsOnId"), CONSTRAINT "TaskDependency_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE, CONSTRAINT "TaskDependency_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "TaskDependency_dependsOnId_idx" ON "TaskDependency"("dependsOnId");
CREATE TABLE "Document" (
  "id" text NOT NULL, "projectId" text NOT NULL, "title" text NOT NULL, "content" text NOT NULL DEFAULT '',
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "Document_pkey" PRIMARY KEY ("id"), CONSTRAINT "Document_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Document_projectId_updatedAt_idx" ON "Document"("projectId","updatedAt");
