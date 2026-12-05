import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { getIdentityContract, errMsg, useIdentity } from "@/hooks/useIdentity";

const schema = z.object({
  name: z.string().min(2, "Enter your full name"),
  email: z.email("Enter a valid email"),
  department: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const STEPS = ["Save profile", "Confirm in wallet", "Confirm on-chain"] as const;

export function RegisterPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: identity } = useIdentity();
  useEffect(() => {
    if (identity && identity.status !== "None") navigate("/", { replace: true });
  }, [identity, navigate]);
  const [step, setStep] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setError(null);
    try {
      setStep(0);
      const { data } = await api.post("/api/users/register-intent", values);
      setStep(1);
      const contract = await getIdentityContract(true);
      const tx = await contract.registerIdentity(data.offChainRefHash);
      setStep(2);
      await tx.wait();
      await qc.invalidateQueries({ queryKey: ["identity"] });
      navigate("/pending");
    } catch (err) {
      setError(errMsg(err));
      setStep(-1);
    }
  };

  const busy = step >= 0;
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Register your identity</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your details stay off-chain. Only a salted hash is recorded on the blockchain, signed by your own wallet.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="tc-card mt-8 space-y-5">
        <label className="tc-label">
          Full name
          <input className="tc-input" placeholder="Jane Doe" disabled={busy} {...register("name")} />
          {errors.name && <span className="mt-1 block text-xs text-destructive">{errors.name.message}</span>}
        </label>
        <label className="tc-label">
          Email
          <input className="tc-input" placeholder="jane@example.com" disabled={busy} {...register("email")} />
          {errors.email && <span className="mt-1 block text-xs text-destructive">{errors.email.message}</span>}
        </label>
        <label className="tc-label">
          Department (optional)
          <input className="tc-input" placeholder="CyberSecurity" disabled={busy} {...register("department")} />
        </label>

        {busy && (
          <ol className="space-y-1.5 rounded-lg border border-border bg-secondary/50 p-3 text-sm">
            {STEPS.map((label, i) => (
              <li
                key={label}
                className={i < step ? "text-primary font-medium" : i === step ? "font-medium text-foreground" : "text-muted-foreground"}
              >
                {i < step ? "✓" : i === step ? "…" : "○"} {label}
              </li>
            ))}
          </ol>
        )}
        {error && (
          <div role="alert" className="tc-alert-error">
            {error}
          </div>
        )}

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Working…" : "Register"}
        </Button>
      </form>
    </div>
  );
}
