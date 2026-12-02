import { useState } from "react";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable/index";
import { GoogleIcon } from "@/components/AuthShell";

export function GoogleButton({ label = "Continue with Google", onDone }: { label?: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/login" });
        if (r.error) {
          toast.error("Google sign-in didn't complete. Please try again.");
          setBusy(false);
          return;
        }
        if (r.redirected) return;
        onDone();
      }}
      className="flex h-11 w-full items-center justify-center gap-[10px] rounded-md border border-[#8E918F] bg-[#131314] px-3 text-sm font-medium text-[#E3E3E3] transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      <GoogleIcon />
      {label}
    </button>
  );
}
