import { useState, useEffect } from "react";
import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useLocation,
} from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import {
  ChevronDown,
  Command,
  Focus,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import type { Dashboard, ProfileInput, PublicUser } from "@git/shared";
import type { Auth } from "../lib/auth";
import { api } from "../lib/api";
import { Logo, Avatar, ErrorMessage } from "../components/common";
import { Button } from "../components/ui/button";
import { Overview } from "../pages/Overview";
import { Profile } from "../features/profile/Profile";
import { useWorkspace } from "../features/work/WorkspaceContext";
import { Projects } from "../features/work/Projects";
import { ProjectBoard } from "../features/work/ProjectBoard";
import { Team } from "../features/work/Team";
import { LiveStatus, Notifications } from "../features/work/Collaboration";
import { Analytics } from "../features/work/Planning";
export function Shell({
  user,
  theme,
  setTheme,
}: {
  user: PublicUser;
  theme: ProfileInput["theme"];
  setTheme: (theme: ProfileInput["theme"]) => void;
}) {
  const {
    workspace,
    workspaces,
    select,
    error: workspaceError,
  } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(false),
    [term, setTerm] = useState(""),
    [focusMode, setFocusMode] = useState(false);
  const navigate = useNavigate(),
    client = useQueryClient(),
    location = useLocation();
  const dashboard = useQuery({
    queryKey: ["dashboard", workspace?.id],
    queryFn: () => api<Dashboard>(`/dashboard?workspaceId=${workspace!.id}`),
    enabled: !!workspace,
  });
  const logout = useMutation({
    mutationFn: () => api<void>("/auth/logout", { method: "POST" }),
    onSuccess: () => {
      client.removeQueries({
        predicate: (query) => query.queryKey[0] !== "auth",
      });
      client.setQueryData(["auth"], null);
      navigate("/");
    },
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setSearch((v) => !v);
      }
      if (e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFocusMode((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const nav = (
    <>
      <div className="sidebar-header">
        <Logo />
        <button
          className="icon-button collapse"
          aria-label="Collapse sidebar"
          onClick={() => setCollapsed(!collapsed)}
        >
          <PanelLeftClose size={19} />
        </button>
        <button
          className="icon-button mobile-close"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        >
          <X />
        </button>
      </div>
      <div className="workspace-card">
        <span className="workspace-icon">
          {dashboard.data?.workspace.name[0] || "W"}
        </span>
        <label className="workspace-select">
          <span className="sr-only">Switch workspace</span>
          <select
            value={workspace?.id || ""}
            onChange={(e) => {
              select(e.target.value);
              navigate("/projects");
            }}
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <small>{workspace?.role.toLowerCase() || "Workspace"}</small>
        </label>
      </div>
      <span className="nav-label">WORKSPACE</span>
      <nav>
        <NavLink
          aria-label="Projects"
          to="/projects"
          onClick={() => setMobile(false)}
        >
          <FolderKanban size={19} />
          <span>Projects</span>
        </NavLink>
        <NavLink
          aria-label="Analytics"
          to="/analytics"
          onClick={() => setMobile(false)}
        >
          <span>Analytics</span>
        </NavLink>
        <NavLink
          aria-label="Workspace & team"
          to="/team"
          onClick={() => setMobile(false)}
        >
          <Users size={19} />
          <span>Workspace & team</span>
        </NavLink>
        <NavLink
          aria-label="Overview"
          to="/"
          end
          onClick={() => setMobile(false)}
        >
          <LayoutDashboard size={19} />
          <span>Overview</span>
        </NavLink>
        <NavLink
          aria-label="Profile & settings"
          to="/profile"
          onClick={() => setMobile(false)}
        >
          <Settings size={19} />
          <span>Profile & settings</span>
        </NavLink>
      </nav>
      <div className="sidebar-bottom">
        <div className="quiet-card">
          <Sparkles size={21} />
          <strong>
            Small beginnings.
            <br />
            Big possibilities.
          </strong>
          <p>Your foundation for better teamwork is ready.</p>
        </div>
        <button
          className="user-row"
          onClick={() => {
            navigate("/profile");
            setMobile(false);
          }}
        >
          <Avatar user={user} />
          <span>
            <strong>{user.name}</strong>
            <small>
              {dashboard.data?.workspace.role.toLowerCase() || "Member"}
            </small>
          </span>
        </button>
      </div>
    </>
  );
  return (
    <div
      className={`app-shell ${collapsed ? "is-collapsed" : ""} ${focusMode ? "focus-mode" : ""}`}
    >
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">{nav}</aside>
      <Dialog.Root open={mobile} onOpenChange={setMobile}>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="mobile-sidebar">
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            <Dialog.Description className="sr-only">
              Workspace pages
            </Dialog.Description>
            {nav}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="app-body">
        <header className="topbar">
          <button
            className="icon-button mobile-toggle"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <span className="breadcrumb">
            Workspace <span>/</span>{" "}
            <strong>
              {location.pathname === "/profile"
                ? "Profile & settings"
                : location.pathname.startsWith("/projects")
                  ? "Projects"
                  : location.pathname === "/team"
                    ? "Workspace & team"
                    : location.pathname === "/analytics"
                      ? "Analytics"
                      : "Overview"}
            </strong>
          </span>
          <div className="top-actions">
            <LiveStatus />
            <button className="search-trigger" onClick={() => setSearch(true)}>
              <Search size={17} />
              <span>Find your way…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              className="icon-button"
              aria-label={focusMode ? "Exit focus mode" : "Enter focus mode"}
              aria-pressed={focusMode}
              title={
                focusMode ? "Exit focus mode (Alt F)" : "Focus mode (Alt F)"
              }
              onClick={() => setFocusMode((v) => !v)}
            >
              <Focus size={19} />
            </button>
            <button
              className="icon-button"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <Notifications />
            <Dropdown.Root>
              <Dropdown.Trigger asChild>
                <button className="avatar-menu" aria-label="Account menu">
                  <Avatar user={user} />
                  <ChevronDown size={14} />
                </button>
              </Dropdown.Trigger>
              <Dropdown.Portal>
                <Dropdown.Content className="dropdown">
                  <Dropdown.Item onSelect={() => navigate("/profile")}>
                    Profile & settings
                  </Dropdown.Item>
                  <Dropdown.Item
                    disabled={logout.isPending}
                    onSelect={() => logout.mutate()}
                  >
                    <LogOut size={16} /> Sign out
                  </Dropdown.Item>
                </Dropdown.Content>
              </Dropdown.Portal>
            </Dropdown.Root>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          <ErrorMessage error={logout.error} />
          <ErrorMessage error={workspaceError} />
          <Routes>
            <Route
              path="/projects"
              element={<Projects key={workspace?.id} />}
            />
            <Route
              path="/projects/:pid"
              element={
                <ProjectBoard
                  key={`${workspace?.id}-${location.pathname}`}
                  userId={user.id}
                />
              }
            />
            <Route
              path="/team"
              element={<Team key={workspace?.id} userId={user.id} />}
            />
            <Route
              path="/analytics"
              element={<Analytics key={workspace?.id} />}
            />
            <Route
              path="/"
              element={
                <Overview
                  user={user}
                  data={dashboard.data}
                  pending={dashboard.isPending}
                  error={dashboard.error}
                  retry={() => void dashboard.refetch()}
                />
              }
            />
            <Route
              path="/profile"
              element={
                <Profile
                  user={user}
                  onSaved={(updated) => {
                    client.setQueryData<Auth>(["auth"], (old) =>
                      old ? { ...old, user: updated } : undefined,
                    );
                    setTheme(updated.theme);
                  }}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer>
          Build with intention. Deliver with confidence.
          <span>Orvix · Build together</span>
        </footer>
      </div>
      <Dialog.Root open={search} onOpenChange={setSearch}>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="command-dialog">
            <Dialog.Title>
              <Command size={20} /> Go somewhere
            </Dialog.Title>
            <Dialog.Description>
              Search available pages in your workspace.
            </Dialog.Description>
            <input
              autoFocus
              placeholder="Search pages…"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            {[
              { label: "Workspace overview", path: "/" },
              { label: "Projects & tasks", path: "/projects" },
              { label: "Workspace & team", path: "/team" },
              { label: "Profile & settings", path: "/profile" },
            ]
              .filter((item) =>
                item.label.toLowerCase().includes(term.toLowerCase()),
              )
              .map((item) => (
                <button
                  key={item.path}
                  onClick={() => {
                    navigate(item.path);
                    setSearch(false);
                    setTerm("");
                  }}
                >
                  {item.label}
                </button>
              ))}
            <Dialog.Close asChild>
              <Button variant="ghost">Close</Button>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
