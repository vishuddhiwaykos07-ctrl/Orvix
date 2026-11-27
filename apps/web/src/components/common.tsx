import { useState, useEffect } from "react";
import { Orbit } from "lucide-react";
import type { PublicUser } from "@git/shared";
export function Logo() {
  return (
    <span className="brand">
      <span className="brand-icon">
        <Orbit size={24} />
      </span>
      Orvix<span className="brand-period">.</span>
    </span>
  );
}
export function ErrorMessage({ error }: { error: Error | null }) {
  return error ? (
    <p className="error" role="alert">
      {error.message}
    </p>
  ) : null;
}

export function Avatar({ user }: { user: PublicUser }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [user.avatarUrl]);
  return user.avatarUrl && !failed ? (
    <img
      className="avatar"
      src={user.avatarUrl}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span className="avatar">
      {user.name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()}
    </span>
  );
}
