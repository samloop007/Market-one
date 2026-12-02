
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/components/storefront/session-provider";
import { useProfile } from "@/hooks/use-profile";
import { Header, Footer } from "@/components/storefront/header";
import { BRAND } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/admin-login")({
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const { user, loading: sessionLoading } = useSession();
  const { isAdmin, loading: profileLoading } = useProfile();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionLoading && !profileLoading && user && isAdmin) {
      window.location.replace("/admin");
    }
  }, [isAdmin, profileLoading, sessionLoading, user]);

  const login = useMutation({
    mutationFn: async () => {
      const { data: sessionData, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      // Display the actual Supabase authentication error
      if (signInError) {
        console.error("Supabase Auth Error:", signInError.message);
        throw new Error(signInError.message);
      }

      if (!sessionData.user) {
        throw new Error("Authentication failed: User not found.");
      }

      const { data: role, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", sessionData.user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (roleError) {
        console.error("Admin Role Error:", roleError.message);
        await supabase.auth.signOut();
        throw new Error("Admin verification failed: " + roleError.message);
      }

      if (!role) {
        await supabase.auth.signOut();
        throw new Error("This account does not have admin access.");
      }
    },

    onSuccess: () => {
      window.location.assign("/admin");
    },

    onError: (error) => {
      setFormError(
        error instanceof Error ? error.message : "Could not sign in."
      );
    },
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!email.trim() || !password) {
      setFormError("Enter your admin email and password.");
      return;
    }

    login.mutate();
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader className="items-center text-center">
            <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-brand/10 text-brand">
              <ShieldCheck className="size-6" aria-hidden />
            </span>

            <CardTitle>{BRAND.name} admin</CardTitle>

            <CardDescription>
              Sign in with the email and password for your authorized
              store-owner account.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form className="space-y-4" onSubmit={submit}>
              <div className="space-y-1.5">
                <Label htmlFor="admin-email">Admin email</Label>

                <Input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password">Password</Label>

                <Input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-sm font-medium text-destructive"
                >
                  {formError}
                </p>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={login.isPending}
              >
                <LockKeyhole aria-hidden />
                {login.isPending
                  ? "Verifying access…"
                  : "Sign in as admin"}
              </Button>
            </form>

            <p className="mt-4 text-center text-xs text-muted-foreground">
              Admin access is assigned to accounts securely by the store owner.
            </p>

            <Button asChild variant="link" className="mt-2 w-full">
              <Link to="/">Back to storefront</Link>
            </Button>
          </CardContent>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
