import { describe, it, expect } from "vitest";
import {
  taskPatchSchema,
  projectPatchSchema,
} from "../../../packages/shared/src/index.ts";
describe("partial updates preserve existing data", () => {
  it("does not reset assignments, dates or priority during a status change", () => {
    expect(taskPatchSchema.parse({ status: "DONE" })).toEqual({
      status: "DONE",
    });
  });
  it("does not reset project metadata during archive/restore", () => {
    expect(projectPatchSchema.parse({ archived: true })).toEqual({
      archived: true,
    });
  });
  it("allows explicit clearing without treating omitted fields as clears", () => {
    expect(taskPatchSchema.parse({ assigneeIds: [], dueDate: null })).toEqual({
      assigneeIds: [],
      dueDate: null,
    });
  });
});
