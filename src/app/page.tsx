"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { LoginScreen } from "@/components/LoginScreen";
import { UserRole } from "@/lib/rbac";

interface MeUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department: string;
  approval_limit_usd: number;
}

export default function HomePage() {
  const qc = useQueryClient();

  const { data: user, isLoading } = useQuery<MeUser | null>({
    queryKey: ["me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return null;
      const json = await res.json();
      return json.ok ? (json.data as MeUser) : null;
    },
    retry: false,
  });

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    qc.setQueryData(["me"], null);
    qc.clear();
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa] text-sm text-[#737373]">
        Loading SupplySphere...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        onSuccess={(loggedInUser) => {
          qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
          qc.setQueryData(["me"], loggedInUser as MeUser);
        }}
      />
    );
  }

  return <AppShell user={user} onLogout={handleLogout} />;
}
