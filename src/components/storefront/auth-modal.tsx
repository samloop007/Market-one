import { useEffect, useState } from "react";
import { createLovableAuth } from "@lovable.dev/cloud-auth-js";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BRAND } from "@/lib/store";

export const TRADE_TYPES = [
  "Grocery / convenience store",
  "General store",
  "Hardware & building",
  "Home & garden center",
  "Pharmacy / health",
  "Pet supply",
  "Office & stationery",
  "Other retail",
] as const;

type AuthModalState = {
  open: boolean;
  tab: "signin" | "signup";
  businessName: string;
  storeType: string;
};

// A tiny module-level controller so any button in the app can open the modal.
const listeners = new Set<() => void>();
let state: AuthModalState = { open: false, tab: "signin", businessName: "", storeType: "" };

function notify() {
  for (const listener of listeners) listener();
}

export function openAuthModal(tab: "signin" | "signup" = "signin") {
  state = { open: true, tab, businessName: "", storeType: "" };
  notify();
}

export function useAuthModal() {
  const [current, setCurrent] = useState<AuthModalState>(state);
  useEffect(() => {
    const onChange = () => setCurrent({ ...state });
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  const close = () => {
    state = { ...state, open: false };
    notify();
  };
  const setField = (patch: Partial<Pick<AuthModalState, "tab" | "businessName" | "storeType">>) => {
    if (!state.open) return;
    state = { ...state, ...patch };
    notify();
  };
  return { ...current, close, setField };
}

export function AuthModal() {
  const modal = useAuthModal();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    if (!modal.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") modal.close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal.open]);

  const auth = useMutation({
    mutationFn: async (input: { email: string; password: string; mode: "signin" | "signup" }) => {
      if (input.mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: input.email,
          password: input.password,
          options: {
            data: {
              business_name: modal.businessName.trim() || null,
              store_type: modal.storeType || null,
            },
          },
        });
        if (error) throw new Error(error.message);
        return data;
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: input.email,
        password: input.password,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: async (data, variables) => {
      toast.success(
        variables.mode === "signup" ? "Trade account created" : "Signed in",
        {
          description:
            variables.mode === "signup"
              ? "Complete your trade details to start ordering once Woleslare verifies your account."
              : undefined,
        },
      );
      modal.close();
      setEmail("");
      setPassword("");
      setFormError(null);
      if (variables.mode === "signup" && data.session) {
        window.location.href = "/account";
      }
    },
    onError: (error) => setFormError(error.message),
  });

  if (!modal.open) return null;

  const google = async () => {
    setGoogleBusy(true);
    try {
      const lovable = createLovableAuth();
      const result = await lovable.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.redirected) return;
      if (result.error) throw result.error;
      if (result.tokens) {
        const { error } = await supabase.auth.setSession({
          access_token: result.tokens.access_token,
          refresh_token: result.tokens.refresh_token,
        });
        if (error) throw new Error(error.message);
        toast.success("Signed in with Google");
        modal.close();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Woleslare"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) modal.close();
      }}
    >
      <div className="w-full max-w-md rounded-xl border bg-card p-6 shadow-lg">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold">{BRAND.name}</h2>
            <p className="text-sm text-muted-foreground">
              Sign in to order wholesale stock for your shop.
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={modal.close}>
            ×
          </Button>
        </div>

        <Tabs value={modal.tab} onValueChange={(v) => modal.setField({ tab: v as "signin" | "signup" })}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="signin">Sign in</TabsTrigger>
            <TabsTrigger value="signup">Open trade account</TabsTrigger>
          </TabsList>

          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!email.trim() || password.length < 8) {
                setFormError("Enter your email and a password of at least 8 characters.");
                return;
              }
              auth.mutate({ email: email.trim(), password, mode: modal.tab });
            }}
          >
            {modal.tab === "signup" && (
              <div className="space-y-4 rounded-lg border bg-secondary/40 p-3">
                <div className="space-y-1.5">
                  <Label htmlFor="business-name">Business name</Label>
                  <Input
                    id="business-name"
                    placeholder="e.g. Corner Market"
                    value={modal.businessName}
                    onChange={(e) => modal.setField({ businessName: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="store-type">Store type</Label>
                  <Select
                    value={modal.storeType}
                    onValueChange={(v) => modal.setField({ storeType: v })}
                  >
                    <SelectTrigger id="store-type" className="w-full">
                      <SelectValue placeholder="Choose your store type" />
                    </SelectTrigger>
                    <SelectContent>
                      {TRADE_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@yourshop.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                autoComplete={modal.tab === "signup" ? "new-password" : "current-password"}
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {formError && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {formError}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={auth.isPending}>
              {auth.isPending
                ? "One moment…"
                : modal.tab === "signup"
                  ? "Create trade account"
                  : "Sign in"}
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
            <span className="h-px flex-1 bg-border" aria-hidden />
            or
            <span className="h-px flex-1 bg-border" aria-hidden />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={google}
            disabled={googleBusy}
          >
            {googleBusy ? "Connecting…" : "Continue with Google"}
          </Button>

          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Orders require a verified trade account. {BRAND.name} reviews new retailers before
            wholesale access is granted.
          </p>
        </Tabs>
      </div>
    </div>
  );
}
