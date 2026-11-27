ALTER TABLE "Project" ADD COLUMN "githubUrl" text NOT NULL DEFAULT '';
CREATE TABLE "Template" (
  "id" text NOT NULL, "workspaceId" text NOT NULL, "name" text NOT NULL,
  "description" text NOT NULL DEFAULT '', "tasks" jsonb NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "Template_pkey" PRIMARY KEY ("id"), CONSTRAINT "Template_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Template_workspaceId_updatedAt_idx" ON "Template"("workspaceId","updatedAt");
