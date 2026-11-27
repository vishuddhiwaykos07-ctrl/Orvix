import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Orbit, ShieldCheck } from "lucide-react";
import { loginSchema, registerSchema } from "@git/shared";
import { api } from "../../lib/api";
import type { Auth } from "../../lib/auth";
import { Logo, ErrorMessage } from "../../components/common";
import { Button } from "../../components/ui/button";
export function AuthPage({ onSuccess }: { onSuccess: (auth: Auth) => void }) {
  const [register, setRegister] = useState(false);
  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(
      register ? registerSchema : loginSchema.extend({ name: z.string() }),
    ),
    defaultValues: { name: "", email: "", password: "" },
  });
  const mutation = useMutation({
    mutationFn: (data: z.infer<typeof registerSchema>) =>
      api<Auth>(`/auth/${register ? "register" : "login"}`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess,
  });
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <Logo />
        <div>
          <span className="eyebrow">
            A LITTLE CLARITY. A LOT OF POSSIBILITY.
          </span>
          <h1>
            Great work
            <br />
            starts together<span>.</span>
          </h1>
          <p>
            A considered space for your ideas, your team, and everything you’re
            building next.
          </p>
          <div className="story-card">
            <div className="story-orbit">
              <Orbit size={48} />
            </div>
            <span className="pill">YOUR NEXT CHAPTER</span>
            <h2>Build. Collaborate. Deliver.</h2>
            <p>Make room for the work that matters.</p>
            <div className="story-lines">
              <i />
              <i />
              <i />
            </div>
          </div>
        </div>
        <small>Orvix / Your workspace for what’s next</small>
      </section>
      <main className="auth-main">
        <div className="auth-box">
          <span className="pill">WELCOME TO ORVIX</span>
          <h1>{register ? "Create your account" : "Welcome back."}</h1>
          <p className="muted">
            {register
              ? "Your next great idea deserves a place to grow."
              : "A clear head. A shared purpose. Let’s get to work."}
          </p>
          <form onSubmit={form.handleSubmit((data) => mutation.mutate(data))}>
            {register && (
              <label>
                Full name
                <input autoComplete="name" {...form.register("name")} />
                <small className="error">
                  {form.formState.errors.name?.message}
                </small>
              </label>
            )}
            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                {...form.register("email")}
              />
              <small className="error">
                {form.formState.errors.email?.message}
              </small>
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                {...form.register("password")}
              />
              <small className="error">
                {form.formState.errors.password?.message}
              </small>
            </label>
            {register && (
              <small className="muted">
                Use at least 12 characters for your password.
              </small>
            )}
            <ErrorMessage error={mutation.error} />
            <Button disabled={mutation.isPending}>
              {mutation.isPending
                ? "Please wait…"
                : register
                  ? "Create account"
                  : "Sign in"}
            </Button>
          </form>
          <p className="auth-switch">
            {register ? "Already have an account?" : "New here?"}{" "}
            <button
              onClick={() => {
                setRegister(!register);
                mutation.reset();
                form.clearErrors();
              }}
            >
              {register ? "Sign in" : "Create an account"}
            </button>
          </p>
          <div className="security-note">
            <ShieldCheck size={17} /> Your workspace, securely yours.
          </div>
        </div>
      </main>
    </div>
  );
}
