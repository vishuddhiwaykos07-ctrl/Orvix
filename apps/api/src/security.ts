import { createHash, randomBytes } from "node:crypto";
export const token = () => randomBytes(32).toString("base64url");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const publicSelect = {
  id: true,
  email: true,
  name: true,
  bio: true,
  skills: true,
  avatarUrl: true,
  theme: true,
  createdAt: true,
} as const;
