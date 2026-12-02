import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { profileQuery } from "@/lib/data";
import { COUNTRY_CODES, profileSchema, type ProfileValues } from "@/lib/validation";
import { FieldError } from "@/components/AuthShell";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/profile")({
  head: () => appHead("Profile", "View and edit your CardioTwin profile."),
  component: Profile,
});

function Profile() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const profile = useQuery({ ...profileQuery(uid), enabled: !!uid });
  const [v, setV] = useState<ProfileValues>({ fullName: "", countryCode: "+91", mobile: "", age: "", email: "", location: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (profile.isSuccess) {
      const p = profile.data;
      setV({ fullName: p?.full_name ?? String(user?.user_metadata?.["full_name"] ?? ""), countryCode: p?.country_code ?? "+91", mobile: p?.mobile ?? "", age: p ? String(p.age) : "", email: user?.email ?? "", location: p?.location ?? "" });
    }
  }, [profile.isSuccess, profile.data, user]);

  const save = useMutation({
    mutationFn: async (d: ProfileValues) => {
      const row = { id: uid, full_name: d.fullName, country_code: d.countryCode, mobile: d.mobile, age: Number(d.age), location: d.location, email: user?.email ?? d.email };
      const { error } = profile.data ? await supabase.from("user_profiles").update(row).eq("id", uid) : await supabase.from("user_profiles").insert(row);
      if (error) throw error;
      let emailChanged = false;
      if (d.email !== user?.email) {
        const r = await supabase.auth.updateUser({ email: d.email });
        if (r.error) throw r.error;
        emailChanged = true;
      }
      return emailChanged;
    },
    onSuccess: (emailChanged) => {
      toast.success(emailChanged ? "Profile saved. Confirm the change from the email sent to your new address." : "Profile saved");
      qc.invalidateQueries({ queryKey: ["profile", uid] });
    },
    onError: (e: { code?: string; message?: string }) => {
      if (e.code === "23505") setErrors({ mobile: "This mobile number is already used by another account" });
      else toast.error(e.message ?? "Couldn't save profile");
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const r = profileSchema.safeParse(v);
    if (!r.success) {
      const errs: Record<string, string> = {};
      for (const i of r.error.issues) errs[String(i.path[0])] ??= i.message;
      setErrors(errs);
      return;
    }
    setErrors({});
    save.mutate(r.data);
  }
  const f = (k: keyof ProfileValues, label: string, props: Record<string, unknown> = {}) => (
    <div>
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} className="mt-2 h-11" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} aria-invalid={!!errors[k]} aria-describedby={`${k}-e`} {...props} />
      <FieldError id={`${k}-e`} msg={errors[k]} />
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Account" title="Profile" description={profile.data ? "Keep your details up to date." : "Complete your profile to personalise your twin."} />
      <Panel className="p-6 sm:p-8">
        {profile.isLoading ? <Skeleton className="h-64" /> : (
          <form onSubmit={submit} noValidate className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">{f("fullName", "Full Name")}</div>
            <div className="sm:col-span-2">
              <Label htmlFor="mobile">Mobile Number</Label>
              <div className="mt-2 grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2">
                <select aria-label="Country code" value={v.countryCode} onChange={(e) => setV({ ...v, countryCode: e.target.value })} className="h-11 rounded-md border border-input bg-transparent px-2 text-sm">
                  {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code} className="bg-popover">{c.label}</option>)}
                </select>
                <Input id="mobile" inputMode="numeric" className="h-11" value={v.mobile} onChange={(e) => setV({ ...v, mobile: e.target.value.replace(/\D/g, "") })} aria-describedby="mobile-e" />
              </div>
              <FieldError id="mobile-e" msg={errors["mobile"]} />
            </div>
            {f("age", "Age", { inputMode: "numeric" })}
            {f("location", "Location")}
            <div className="sm:col-span-2">{f("email", "Email Address", { type: "email" })}</div>
            <Button type="submit" disabled={save.isPending} className="bg-brand h-11 sm:col-span-2 sm:justify-self-start sm:px-8">{save.isPending && <Loader2 className="animate-spin" />} Save changes</Button>
          </form>
        )}
      </Panel>
    </div>
  );
}
