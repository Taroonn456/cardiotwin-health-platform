import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { KeyRound, Loader2, LogOut, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { passwordSchema } from "@/lib/validation";
import { FieldError } from "@/components/AuthShell";
import { PasswordInput } from "@/components/PasswordInput";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/settings")({
  head: () => appHead("Settings", "Account security and preferences."),
  component: Settings,
});

function Settings() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const isEmailUser = user?.app_metadata?.["provider"] === "email";

  async function change(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!cur) errs["cur"] = "Enter your current password";
    const r = passwordSchema.safeParse(pw);
    if (!r.success) errs["pw"] = r.error.issues[0]?.message ?? "Invalid";
    if (pw !== pw2) errs["pw2"] = "Passwords do not match";
    setErr(errs);
    if (Object.keys(errs).length || !user?.email) return;
    setBusy(true);
    const check = await supabase.auth.signInWithPassword({ email: user.email, password: cur });
    if (check.error) { setBusy(false); setErr({ cur: "Current password is incorrect" }); return; }
    const { error } = await supabase.auth.updateUser({ password: pw, current_password: cur } as never);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setCur(""); setPw(""); setPw2("");
    toast.success("Password updated");
  }

  async function sendReset() {
    if (!user?.email) return;
    setSending(true);
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: `${window.location.origin}/reset-password` });
    setSending(false);
    if (error) toast.error("Couldn't send reset email");
    else toast.success(`Reset link sent to ${user.email}`);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader eyebrow="Account" title="Settings" description="Security and session controls." />
      <Panel>
        <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-accent" /><p className="font-semibold">Account security</p></div>
        <p className="mt-2 text-sm text-muted-foreground">Signed in as {user?.email} via {String(user?.app_metadata?.["provider"] ?? "email")}.</p>
      </Panel>
      {isEmailUser && (
        <Panel>
          <div className="flex items-center gap-3"><KeyRound className="h-5 w-5 text-accent" /><p className="font-semibold">Change password</p></div>
          <form onSubmit={change} noValidate className="mt-4 grid gap-4">
            <div><Label htmlFor="cur">Current password</Label><div className="mt-2"><PasswordInput id="cur" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></div><FieldError id="cur-e" msg={err["cur"]} /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="npw">New password</Label><div className="mt-2"><PasswordInput id="npw" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></div><FieldError id="npw-e" msg={err["pw"]} /></div>
              <div><Label htmlFor="npw2">Confirm new password</Label><div className="mt-2"><PasswordInput id="npw2" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></div><FieldError id="npw2-e" msg={err["pw2"]} /></div>
            </div>
            <Button type="submit" disabled={busy} className="bg-brand justify-self-start">{busy && <Loader2 className="animate-spin" />} Update password</Button>
          </form>
        </Panel>
      )}
      <Panel>
        <div className="flex items-center gap-3"><Mail className="h-5 w-5 text-accent" /><p className="font-semibold">Password reset</p></div>
        <p className="mt-2 text-sm text-muted-foreground">Email yourself a secure link to set a new password.</p>
        <Button variant="outline" className="mt-4" onClick={sendReset} disabled={sending}>{sending && <Loader2 className="animate-spin" />} Send reset link</Button>
      </Panel>
      <Panel>
        <div className="flex items-center gap-3"><LogOut className="h-5 w-5 text-destructive" /><p className="font-semibold">Session</p></div>
        <Button variant="destructive" className="mt-4" onClick={async () => { await signOut(); nav({ to: "/login" }); }}><LogOut /> Log out</Button>
      </Panel>
    </div>
  );
}
