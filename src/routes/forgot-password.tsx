import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { emailSchema } from "@/lib/validation";
import { AuthShell, FieldError } from "@/components/AuthShell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset password — CardioTwin" },
      { name: "description", content: "Request a CardioTwin password reset link." },
      { property: "og:title", content: "Reset password — CardioTwin" },
      { property: "og:description", content: "Request a password reset link." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Forgot,
});

function Forgot() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = emailSchema.safeParse(email);
    if (!r.success) return setErr(r.error.issues[0]?.message ?? "Invalid email");
    setErr("");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(r.data, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) return setErr("We couldn't send the email right now. Please try again shortly.");
    setSent(true);
  }
  return (
    <AuthShell title="Forgot password" subtitle="We'll email you a secure link to set a new password.">
      {sent ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <MailCheck className="h-10 w-10 text-success" />
          <p>If an account exists for <strong>{email}</strong>, a reset link is on its way.</p>
          <Link to="/login" className="text-sm text-accent hover:underline">Back to login</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <div>
            <Label htmlFor="email">Email address</Label>
            <Input id="email" type="email" className="mt-2 h-11" value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby="e-err" />
            <FieldError id="e-err" msg={err} />
          </div>
          <Button type="submit" disabled={busy} className="bg-brand h-11 w-full">{busy && <Loader2 className="animate-spin" />} Send reset link</Button>
          <p className="text-center text-sm"><Link to="/login" className="text-accent hover:underline">Back to login</Link></p>
        </form>
      )}
    </AuthShell>
  );
}
