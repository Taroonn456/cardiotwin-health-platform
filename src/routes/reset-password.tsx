import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { passwordSchema } from "@/lib/validation";
import { AuthShell, FieldError } from "@/components/AuthShell";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — CardioTwin" },
      { name: "description", content: "Choose a new CardioTwin password." },
      { property: "og:title", content: "Set a new password — CardioTwin" },
      { property: "og:description", content: "Choose a new password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((e) => {
      if (e === "PASSWORD_RECOVERY" || e === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data: d }) => {
      if (d.session || isRecovery) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = passwordSchema.safeParse(pw);
    const errs: Record<string, string> = {};
    if (!r.success) errs["pw"] = r.error.issues[0]?.message ?? "Invalid";
    if (pw !== pw2) errs["pw2"] = "Passwords do not match";
    setErr(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr({ pw: "This reset link may have expired. Request a new one." });
    toast.success("Password updated");
    nav({ to: "/dashboard" });
  }
  return (
    <AuthShell title="Set a new password" subtitle="Use 8+ characters with upper and lower case, a number and a symbol.">
      {!ready ? (
        <p className="text-sm text-muted-foreground">Open this page from the link in your reset email.</p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <div><Label htmlFor="pw">New password</Label><div className="mt-2"><PasswordInput id="pw" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></div><FieldError id="pw-e" msg={err["pw"]} /></div>
          <div><Label htmlFor="pw2">Confirm password</Label><div className="mt-2"><PasswordInput id="pw2" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></div><FieldError id="pw2-e" msg={err["pw2"]} /></div>
          <Button type="submit" disabled={busy} className="bg-brand h-11 w-full">{busy && <Loader2 className="animate-spin" />} Update password</Button>
        </form>
      )}
    </AuthShell>
  );
}
