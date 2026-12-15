import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Lock, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createRegisterIntent, syncChainIndex } from "@/api/users";
import { IS_DEMO_MODE } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { getIdentityContract, errMsg, useIdentity } from "@/hooks/useIdentity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/shared/PageHeader";
import { AddressChip } from "@/components/shared/AddressChip";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { cn } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your full name (at least 2 characters)"),
  email: z.email("Enter a valid institutional or personal email"),
  department: z.string().trim().max(80).optional(),
});
type FormValues = z.infer<typeof schema>;

const WIZARD_STEPS = [
  { id: 0, title: "Identity details" },
  { id: 1, title: "Privacy review" },
  { id: 2, title: "Sign on-chain" },
] as const;

export function RegisterPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { address } = useAuth();
  const { data: identity } = useIdentity();

  useEffect(() => {
    if (identity && identity.status !== "None") {
      navigate("/", { replace: true });
    }
  }, [identity, navigate]);

  const [wizardStep, setWizardStep] = useState<0 | 1 | 2>(0);
  const [txStage, setTxStage] = useState<TxStepStage>("idle");
  const [failedAt, setFailedAt] = useState<"preparing" | "wallet" | "confirming">("preparing");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isValid },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: { name: "", email: "", department: "" },
  });

  const nextToReview = async () => {
    const valid = await trigger(["name", "email", "department"]);
    if (valid) setWizardStep(1);
  };

  const executeRegistration = async (values: FormValues) => {
    setError(null);
    setTxHash(null);
    setWizardStep(2);

    let currentPhase: "preparing" | "wallet" | "confirming" = "preparing";
    try {
      setTxStage("preparing");
      const data = await createRegisterIntent(values);

      currentPhase = "wallet";
      setTxStage("wallet");

      if (IS_DEMO_MODE && !window.ethereum) {
        await new Promise((r) => setTimeout(r, 350));
        const mockHash = "0x" + "de".repeat(32);
        setTxHash(mockHash);
        currentPhase = "confirming";
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
      } else {
        const contract = await getIdentityContract(true);
        const tx = await contract.registerIdentity(data.offChainRefHash);
        setTxHash(tx.hash);
        currentPhase = "confirming";
        setTxStage("confirming");
        await tx.wait();
        await syncChainIndex().catch(() => {});
      }

      setTxStage("done");
      toast.success("Identity registered on-chain. Awaiting admin approval.");
      await qc.invalidateQueries({ queryKey: ["identity"] });
      navigate("/pending");
    } catch (err) {
      setFailedAt(currentPhase);
      setTxStage("error");
      setError(errMsg(err));
    }
  };

  const busy = txStage === "preparing" || txStage === "wallet" || txStage === "confirming";
  const values = getValues();

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Register Your Identity"
        description="Your personal details remain off-chain. Only a salted reference hash is signed and stored on-chain."
        breadcrumbs={[{ label: "Onboarding" }, { label: "Register" }]}
      />

      <div className="mx-auto max-w-2xl space-y-6">
        {/* Stepper Header */}
        <ol className="grid grid-cols-3 gap-2" aria-label="Registration progress">
          {WIZARD_STEPS.map((s) => {
            const active = wizardStep === s.id;
            const done = wizardStep > s.id || txStage === "done";
            return (
              <li
                key={s.id}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-xs transition-colors",
                  done
                    ? "border-success-border bg-success-bg/60 text-success-foreground"
                    : active
                      ? "border-primary bg-accent-bg text-accent-foreground font-semibold"
                      : "border-border bg-card text-muted-foreground"
                )}
              >
                <span className="font-mono text-[11px] opacity-80">0{s.id + 1} · </span>
                <span>{s.title}</span>
              </li>
            );
          })}
        </ol>

        <form onSubmit={handleSubmit(executeRegistration)} className="tc-card space-y-5">
          {wizardStep === 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <UserPlus className="size-4 text-primary" aria-hidden="true" />
                <span>Step 1 · Enter off-chain profile details</span>
              </div>

              <label className="tc-label">
                Full name
                <Input
                  autoComplete="name"
                  placeholder="Alice Mercer"
                  className="mt-1.5"
                  aria-invalid={Boolean(errors.name)}
                  {...register("name")}
                />
                {errors.name && (
                  <span role="alert" className="mt-1 block text-xs text-danger-foreground">
                    {errors.name.message}
                  </span>
                )}
              </label>

              <label className="tc-label">
                Email address
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="alice@university.edu"
                  className="mt-1.5"
                  aria-invalid={Boolean(errors.email)}
                  {...register("email")}
                />
                {errors.email && (
                  <span role="alert" className="mt-1 block text-xs text-danger-foreground">
                    {errors.email.message}
                  </span>
                )}
              </label>

              <label className="tc-label">
                Department or unit (optional)
                <Input
                  autoComplete="organization-title"
                  placeholder="Computer Science"
                  className="mt-1.5"
                  {...register("department")}
                />
              </label>

              <div className="flex justify-end pt-2">
                <Button type="button" onClick={nextToReview} disabled={!isValid} className="min-h-11 sm:min-h-9">
                  Review privacy
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          {wizardStep === 1 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Lock className="size-4 text-primary" aria-hidden="true" />
                <span>Step 2 · Review on-chain vs off-chain boundary</span>
              </div>

              <div className="rounded-xl border border-accent-border bg-accent-bg/50 p-4 space-y-2 text-xs text-accent-foreground">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  Zero PII on the blockchain
                </p>
                <p className="leading-relaxed">
                  TrustChain generates a salted <code className="font-mono">keccak256</code> reference hash of your
                  profile ID. Only that hash and your wallet address are sent to{" "}
                  <code className="font-mono">IdentityContract.registerIdentity()</code>.
                </p>
              </div>

              <dl className="grid gap-3 rounded-xl border border-border bg-secondary/40 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Full Name (Off-chain)</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{values.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Email (Off-chain)</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{values.email}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Department</dt>
                  <dd className="mt-0.5 text-foreground">{values.department || "Not specified"}</dd>
                </div>
                {address && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Signing Wallet (On-chain)</dt>
                    <dd className="mt-1">
                      <AddressChip address={address} />
                    </dd>
                  </div>
                )}
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Button type="button" variant="outline" onClick={() => setWizardStep(0)} className="min-h-11 sm:min-h-9">
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Edit details
                </Button>
                <Button type="submit" className="min-h-11 sm:min-h-9">
                  Confirm &amp; Register in Wallet
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          {wizardStep === 2 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">Step 3 · Transaction confirmation</span>
                {!busy && txStage !== "done" && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setWizardStep(1)}>
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Back
                  </Button>
                )}
              </div>

              <TransactionStepper
                stage={txStage}
                failedAtStage={failedAt}
                txHash={txHash}
                error={error}
                onRetry={() => executeRegistration(getValues())}
              />
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
