import { Link } from "react-router";
import {
  Activity,
  Check,
  FolderKanban,
  GitBranch,
  Sparkles,
  Users,
} from "lucide-react";
import type { PublicUser, Dashboard } from "@git/shared";
import { ErrorMessage } from "../components/common";
import { Button } from "../components/ui/button";
export function Overview({
  user,
  data,
  pending,
  error,
  retry,
}: {
  user: PublicUser;
  data: Dashboard | undefined;
  pending: boolean;
  error: Error | null;
  retry: () => void;
}) {
  const completed = !!user.bio && user.skills.length > 0;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR WORK, IN PERSPECTIVE</span>
          <h1>
            Welcome home, {user.name.split(" ")[0]}
            <span className="accent">.</span>
          </h1>
          <p className="muted">
            A little focus today. A meaningful step forward.
          </p>
        </div>
        <span className="date-label">
          {new Date().toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
          })}
        </span>
      </div>
      <section className="welcome-banner">
        <div>
          <span className="pill">
            <span className="live-dot" /> YOUR WORKSPACE IS READY
          </span>
          <h2>
            Make space for
            <br />
            your next big idea.
          </h2>
          <p>
            Start with you. Add your skills, introduce yourself,
            <br className="desktop-break" /> and set the tone for everything
            that comes next.
          </p>
          <Link className="button button-light" to="/profile">
            {completed ? "View your profile" : "Complete your profile"}
          </Link>
        </div>
        <div className="banner-art" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="art-core">
            <GitBranch size={52} />
          </div>
          <div className="art-chip chip-one">
            <Check size={17} /> A fresh start
          </div>
          <div className="art-chip chip-two">
            <Sparkles size={17} /> Built for possibility
          </div>
          <span className="art-dot" />
        </div>
      </section>
      {error ? (
        <section className="panel">
          <ErrorMessage error={error} />
          <Button onClick={retry}>Try again</Button>
        </section>
      ) : (
        <section className="stats-grid" aria-label="Workspace statistics">
          {pending
            ? [1, 2, 3].map((i) => (
                <div key={i} className="stat-card skeleton" />
              ))
            : data?.stats.map((stat, i) => {
                const Icon = [FolderKanban, Users, Activity][i];
                return (
                  <div className="stat-card" key={stat.label}>
                    <div className={`stat-icon stat-${i}`}>
                      <Icon size={21} />
                    </div>
                    <div>
                      <span className="muted">{stat.label}</span>
                      <strong>{stat.value.toString().padStart(2, "0")}</strong>
                    </div>
                  </div>
                );
              })}
        </section>
      )}
      <div className="overview-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Your launchpad</h2>
            <span className="muted">{completed ? "2" : "1"} of 2 complete</span>
          </div>
          <p className="muted">Good things start with a strong foundation.</p>
          <div className="progress">
            <span style={{ width: completed ? "100%" : "50%" }} />
          </div>
          <div className="checklist-row">
            <span className="check-circle">
              <Check size={16} />
            </span>
            <div>
              <strong>A place to call your own</strong>
              <p>Your account and personal workspace are ready.</p>
            </div>
            <span className="pill subtle">Done</span>
          </div>
          <Link to="/profile" className="checklist-row">
            <span className={completed ? "check-circle" : "empty-circle"}>
              {completed && <Check size={16} />}
            </span>
            <div>
              <strong>Make it feel like you</strong>
              <p>Add a bio and skills to complete your profile.</p>
            </div>
            <span className="text-link">{completed ? "Edit" : "Set up"}</span>
          </Link>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Recent activity</h2>
            <Activity size={18} />
          </div>
          <p className="muted">The first steps of your story.</p>
          <div className="activity-list">
            {data?.activity.map((item) => (
              <div className="activity-item" key={item.id}>
                <span className="activity-icon">
                  <GitBranch size={17} />
                </span>
                <div>
                  <strong>{item.action}</strong>
                  <p>
                    {new Date(item.createdAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>
            ))}
            {!pending && !data?.activity.length && (
              <p className="muted">No activity yet.</p>
            )}
          </div>
        </section>
      </div>
      <section className="next-chapter">
        <span className="next-icon">
          <FolderKanban size={26} />
        </span>
        <div>
          <span className="eyebrow">YOUR TEAM'S NEXT CHAPTER</span>
          <h3>From ideas to organized action.</h3>
          <p className="muted">
            Plan your next project, assign tasks, and keep your team moving
            together.
          </p>
        </div>
        <Link to="/projects" className="button button-outline">
          Explore projects
        </Link>
      </section>
    </>
  );
}
