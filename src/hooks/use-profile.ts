import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/components/storefront/session-provider";
import type { Profile } from "@/lib/store";

export type ProfileInfo = {
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  saveBusiness: (input: {
    business_name: string;
    resale_tax_id: string;
    store_type: string;
    business_phone: string;
  }) => Promise<void>;
};

export function useProfile(): ProfileInfo {
  const { user } = useSession();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user!.id),
      ]);
      if (profileRes.error) throw profileRes.error;
      if (rolesRes.error) throw rolesRes.error;
      return {
        profile: (profileRes.data as Profile | null) ?? null,
        isAdmin: (rolesRes.data ?? []).some((role) => role.role === "admin"),
      };
    },
  });

  const save = useMutation({
    mutationFn: async (input: {
      business_name: string;
      resale_tax_id: string;
      store_type: string;
      business_phone: string;
    }) => {
      const { error } = await supabase.from("profiles").update(input).eq("id", user!.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });

  return {
    profile: data?.profile ?? null,
    isAdmin: data?.isAdmin ?? false,
    loading: !user || isLoading,
    saveBusiness: async (input) => {
      await save.mutateAsync(input);
    },
  };
}
