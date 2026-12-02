import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const profileQuery = (uid: string) =>
  queryOptions({
    queryKey: ["profile", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_profiles").select("*").eq("id", uid).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const ecgQuery = (uid: string) =>
  queryOptions({
    queryKey: ["ecg", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("ecg_records").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const historyQuery = (uid: string) =>
  queryOptions({
    queryKey: ["history", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("assessment_history").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const predictionsQuery = (uid: string) =>
  queryOptions({
    queryKey: ["predictions", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("predictions").select("*, explanations(*)").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const clinicalQuery = (uid: string) =>
  queryOptions({
    queryKey: ["clinical", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("clinical_data").select("*").order("recorded_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export function displayName(profileName: string | null | undefined, email: string | undefined, meta: Record<string, unknown> | undefined) {
  return profileName || (typeof meta?.["full_name"] === "string" ? (meta["full_name"] as string) : "") || email?.split("@")[0] || "there";
}
