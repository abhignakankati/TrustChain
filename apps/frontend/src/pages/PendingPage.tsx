import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { errMsg, useIdentity } from "@/hooks/useIdentity";

export function PendingPage() {
  const navigate = useNavigate();
  const { data: identity } = useIdentity();
  const { data: profile, isLoading, error } = useQuery({
    queryKey: ["me"],
    queryFn: async () => (await api.get("/api/users/me")).data,
    refetchInterval: 5000,
    retry: false,
  });

  useEffect(() => {
    if (identity && identity.status !== "Pending" && identity.status !== "None") navigate("/");
  }, [identity, navigate]);

  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
      <div className="tc-card">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-border border-t-primary" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Waiting for admin approval</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your registration is on-chain. This page updates automatically once an administrator approves you.
        </p>

        {isLoading && <p className="mt-6 text-xs text-muted-foreground">Loading your off-chain profile…</p>}
        {error && <p className="tc-alert-error mt-6 text-left">{errMsg(error)}</p>}
        {profile && (
          <div className="mt-8 space-y-1.5 rounded-lg border border-border bg-secondary/40 p-4 text-left text-sm">
            <p><span className="text-muted-foreground">Name:</span> <span className="font-medium">{profile.name}</span></p>
            <p><span className="text-muted-foreground">Email:</span> <span className="font-medium">{profile.email}</span></p>
            {profile.department && (
              <p><span className="text-muted-foreground">Department:</span> <span className="font-medium">{profile.department}</span></p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
