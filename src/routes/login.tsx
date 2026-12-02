import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { loginSchema } from "@/lib/validation";
import { AuthShell, FieldError } from "@/components/AuthShell";
import { GoogleButton } from "@/components/GoogleButton";
import { PasswordInput } from "@/components/PasswordInput";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Login — CardioTwin" },
      { name: "description", content: "Sign in to your CardioTwin cardiac digital twin." },
      { property: "og:title", content: "Login — CardioTwin" },
      { property: "og:description", content: "Sign in to your CardioTwin account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Login,
});

function Login() {
  const nav = useNavigate();
  const { user, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) nav({ to: "/dashboard" });
  }, [user, loading, nav]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const r = loginSchema.safeParse({ email, password });
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword(r.data);
    setBusy(false);
    if (error) {
      setFormError(error.message.toLowerCase().includes("invalid") ? "Incorrect email or password." : "We couldn't sign you in. Please try again.");
      return;
    }
    nav({ to: "/dashboard" });
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue to your cardiac digital twin.">
      <form onSubmit={submit} noValidate className="space-y-5">
        <div>
          <Label htmlFor="email">Email address</Label>
          <Input id="email" type="email" autoComplete="email" className="mt-2 h-11" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors["email"]} aria-describedby="email-err" />
          <FieldError id="email-err" msg={errors["email"]} />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to="/forgot-password" className="text-xs text-accent hover:underline">Forgot Password?</Link>
          </div>
          <div className="mt-2">
            <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors["password"]} aria-describedby="pw-err" />
          </div>
          <FieldError id="pw-err" msg={errors["password"]} />
        </div>
        {formError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
        <Button type="submit" disabled={busy} className="bg-brand h-11 w-full text-base">
          {busy && <Loader2 className="animate-spin" />} Login
        </Button>
      </form>
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
      <GoogleButton label="Sign in with Google" onDone={() => nav({ to: "/dashboard" })} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to CardioTwin? <Link to="/signup" className="font-medium text-accent hover:underline">Sign Up</Link>
      </p>
    </AuthShell>
  );
}
