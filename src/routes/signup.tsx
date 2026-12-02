import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { COUNTRY_CODES, signupSchema, type SignupValues } from "@/lib/validation";
import { AuthShell, FieldError } from "@/components/AuthShell";
import { GoogleButton } from "@/components/GoogleButton";
import { PasswordInput } from "@/components/PasswordInput";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Sign Up — CardioTwin" },
      { name: "description", content: "Create your CardioTwin account and personal cardiac digital twin." },
      { property: "og:title", content: "Sign Up — CardioTwin" },
      { property: "og:description", content: "Create your CardioTwin account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Signup,
});

const empty: SignupValues = { fullName: "", countryCode: "+91", mobile: "", age: "", email: "", location: "", password: "", confirmPassword: "", consent: false };

function Signup() {
  const nav = useNavigate();
  const { user, loading } = useAuth();
  const [v, setV] = useState<SignupValues>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!loading && user && !busy) nav({ to: "/dashboard" });
  }, [user, loading, busy, nav]);

  function validate(next: SignupValues) {
    const r = signupSchema.safeParse(next);
    const e: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    return e;
  }
  function set<K extends keyof SignupValues>(k: K, val: SignupValues[K]) {
    const next = { ...v, [k]: val };
    setV(next);
    if (touched[k as string]) setErrors(validate(next));
  }
  const blur = (k: string) => () => {
    setTouched((t) => ({ ...t, [k]: true }));
    setErrors(validate(v));
  };
  const show = (k: string) => (touched[k] ? errors[k] : undefined);
  const ok = (k: string) => touched[k] && !errors[k];

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const all = Object.fromEntries(Object.keys(empty).map((k) => [k, true]));
    setTouched(all);
    const errs = validate(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const d = signupSchema.parse(v);
    setBusy(true);
    const { data: free } = await supabase.rpc("mobile_available", { _cc: d.countryCode, _mobile: d.mobile });
    if (free === false) {
      setBusy(false);
      setErrors({ mobile: "An account with this mobile number already exists" });
      return;
    }
    const { data, error } = await supabase.auth.signUp({
      email: d.email,
      password: d.password,
      options: {
        emailRedirectTo: window.location.origin + "/dashboard",
        data: { full_name: d.fullName, country_code: d.countryCode, mobile: d.mobile, age: Number(d.age), location: d.location },
      },
    });
    setBusy(false);
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("already")) setErrors({ email: "An account with this email already exists. Try logging in." });
      else if (m.includes("database")) setFormError("Some details couldn't be saved — please check your mobile number and try again.");
      else setFormError(error.message);
      return;
    }
    if (data.user && data.user.identities?.length === 0) {
      setErrors({ email: "An account with this email already exists. Try logging in." });
      return;
    }
    toast.success("Account created — welcome to CardioTwin!");
    if (data.session) nav({ to: "/dashboard" });
    else setFormError("Check your email to confirm your account, then log in.");
  }

  const field = (k: keyof SignupValues, label: string, props: Record<string, unknown> = {}) => (
    <div>
      <Label htmlFor={k}>{label}</Label>
      <div className="relative mt-2">
        <Input id={k} className="h-11 pr-9" value={String(v[k])} onChange={(e) => set(k, e.target.value as never)} onBlur={blur(k)} aria-invalid={!!show(k)} aria-describedby={`${k}-err`} {...props} />
        {ok(k) && <CheckCircle2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-success" aria-hidden />}
      </div>
      <FieldError id={`${k}-err`} msg={show(k)} />
    </div>
  );

  return (
    <AuthShell title="Create your account" subtitle="Start building your personal cardiac digital twin.">
      <form onSubmit={submit} noValidate className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">{field("fullName", "Full Name", { autoComplete: "name" })}</div>
        <div className="sm:col-span-2">
          <Label htmlFor="mobile">Mobile Number</Label>
          <div className="mt-2 grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2">
            <select aria-label="Country code" value={v.countryCode} onChange={(e) => set("countryCode", e.target.value)} className="h-11 rounded-md border border-input bg-transparent px-2 text-sm">
              {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code} className="bg-popover">{c.label}</option>)}
            </select>
            <Input id="mobile" inputMode="numeric" autoComplete="tel-national" className="h-11" value={v.mobile} onChange={(e) => set("mobile", e.target.value.replace(/\D/g, ""))} onBlur={blur("mobile")} aria-invalid={!!show("mobile")} aria-describedby="mobile-err" />
          </div>
          <FieldError id="mobile-err" msg={show("mobile")} />
        </div>
        {field("age", "Age", { inputMode: "numeric" })}
        {field("location", "Location", { autoComplete: "address-level2", placeholder: "City, Country" })}
        <div className="sm:col-span-2">{field("email", "Email Address", { type: "email", autoComplete: "email" })}</div>
        <div>
          <Label htmlFor="password">Password</Label>
          <div className="mt-2"><PasswordInput id="password" autoComplete="new-password" value={v.password} onChange={(e) => set("password", e.target.value)} onBlur={blur("password")} aria-describedby="password-err" /></div>
          <FieldError id="password-err" msg={show("password")} />
        </div>
        <div>
          <Label htmlFor="confirmPassword">Confirm Password</Label>
          <div className="mt-2"><PasswordInput id="confirmPassword" autoComplete="new-password" value={v.confirmPassword} onChange={(e) => set("confirmPassword", e.target.value)} onBlur={blur("confirmPassword")} aria-describedby="confirmPassword-err" /></div>
          <FieldError id="confirmPassword-err" msg={show("confirmPassword")} />
        </div>
        <div className="sm:col-span-2">
          <div className="flex items-start gap-3">
            <Checkbox id="consent" checked={v.consent} onCheckedChange={(c) => { setTouched((t) => ({ ...t, consent: true })); set("consent", c === true); }} className="mt-0.5" />
            <Label htmlFor="consent" className="text-sm font-normal leading-snug text-muted-foreground">
              I agree to the Terms of Use and Privacy Policy, and understand CardioTwin is a research prototype, not a medical diagnostic tool.
            </Label>
          </div>
          <FieldError id="consent-err" msg={show("consent")} />
        </div>
        {formError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive sm:col-span-2">{formError}</p>}
        <Button type="submit" disabled={busy} className="bg-brand h-11 text-base sm:col-span-2">{busy && <Loader2 className="animate-spin" />} Create account</Button>
      </form>
      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
      <GoogleButton label="Sign up with Google" onDone={() => nav({ to: "/dashboard" })} />
      <p className="mt-6 text-center text-sm text-muted-foreground">Already have an account? <Link to="/login" className="font-medium text-accent hover:underline">Login</Link></p>
    </AuthShell>
  );
}
