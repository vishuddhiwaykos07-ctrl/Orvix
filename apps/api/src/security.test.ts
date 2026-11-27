import { describe, it, expect } from "vitest";
import { digest, token } from "./security.ts";
import {
  registerSchema,
  profileSchema,
} from "../../../packages/shared/src/index.ts";
describe("security primitives", () => {
  it("generates independent strong tokens and hashes them for storage", () => {
    const a = token(),
      b = token();
    expect(a).not.toBe(b);
    expect(a.length).toBe(43);
    expect(digest(a)).toHaveLength(64);
    expect(digest(a)).not.toContain(a);
    expect(digest(a)).toBe(digest(a));
  });
  it("normalizes email and rejects weak registration passwords", () => {
    expect(
      registerSchema.parse({
        name: "Alex",
        email: " ALEX@example.COM ",
        password: "long-password-test",
      }).email,
    ).toBe("alex@example.com");
    expect(
      registerSchema.safeParse({ name: "A", email: "invalid", password: "123" })
        .success,
    ).toBe(false);
  });
  it("rejects executable avatar URLs and oversized bios", () => {
    const base = {
      name: "Alex",
      bio: "",
      skills: [],
      avatarUrl: "",
      theme: "system",
    };
    expect(profileSchema.safeParse(base).success).toBe(true);
    expect(
      profileSchema.safeParse({ ...base, avatarUrl: "javascript:alert(1)" })
        .success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({ ...base, bio: "x".repeat(501) }).success,
    ).toBe(false);
  });
});
