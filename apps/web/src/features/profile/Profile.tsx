import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { profileSchema } from "@git/shared";
import type { ProfileInput, PublicUser } from "@git/shared";
import { api } from "../../lib/api";
import { Avatar, ErrorMessage } from "../../components/common";
import { Button } from "../../components/ui/button";
export function Profile({
  user,
  onSaved,
}: {
  user: PublicUser;
  onSaved: (user: PublicUser) => void;
}) {
  const [saved, setSaved] = useState(false);
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user.name,
      bio: user.bio,
      skills: user.skills,
      avatarUrl: user.avatarUrl,
      theme: user.theme,
    },
  });
  const mutation = useMutation({
    mutationFn: (input: ProfileInput) =>
      api<{ user: PublicUser }>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: ({ user }) => {
      onSaved(user);
      form.reset({
        name: user.name,
        bio: user.bio,
        skills: user.skills,
        avatarUrl: user.avatarUrl,
        theme: user.theme,
      });
      setSaved(true);
    },
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR CORNER OF THE WORKSPACE</span>
          <h1>
            Profile & settings<span className="accent">.</span>
          </h1>
          <p className="muted">A few details that make all the difference.</p>
        </div>
      </div>
      <form
        className="panel profile-panel"
        onChange={() => setSaved(false)}
        onSubmit={form.handleSubmit((data) => mutation.mutate(data))}
      >
        <div className="profile-intro">
          <Avatar user={user} />
          <div>
            <h2>{user.name}</h2>
            <p className="muted">{user.email}</p>
          </div>
          <span className="pill subtle">Your account</span>
        </div>
        <div className="form-grid">
          <label>
            Display name
            <input {...form.register("name")} />
            <small className="error">
              {form.formState.errors.name?.message}
            </small>
          </label>
          <label>
            Email address
            <input value={user.email} disabled />
            <small className="muted">
              Email changes are not available in this release.
            </small>
          </label>
          <label className="full">
            About you
            <textarea
              rows={4}
              maxLength={500}
              placeholder="What are you building? What inspires you?"
              {...form.register("bio")}
            />
            <small className="error">
              {form.formState.errors.bio?.message}
            </small>
          </label>
          <label className="full">
            Skills
            <input
              defaultValue={user.skills.join(", ")}
              placeholder="Design, TypeScript, Project planning"
              onChange={(e) =>
                form.setValue(
                  "skills",
                  e.target.value
                    .split(",")
                    .map((v) => v.trim())
                    .filter(Boolean),
                  { shouldDirty: true },
                )
              }
            />
            <small className="muted">
              Separate skills with commas. Up to 15 skills.
            </small>
            <small className="error">
              {form.formState.errors.skills?.message}
            </small>
          </label>
          <label className="full">
            Avatar image URL
            <input placeholder="https://…" {...form.register("avatarUrl")} />
            <small className="muted">
              Use a publicly accessible HTTPS image. Leave blank for initials.
            </small>
            <small className="error">
              {form.formState.errors.avatarUrl?.message}
            </small>
          </label>
          <label>
            Appearance
            <select {...form.register("theme")}>
              <option value="system">Match system</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>
        <ErrorMessage error={mutation.error} />
        <div className="form-footer">
          <span role="status">
            {saved
              ? "Profile saved successfully."
              : "Your profile is visible in your workspace."}
          </span>
          <Button disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </>
  );
}
