import { useState } from "react";
import { Award, CheckCircle2, Eye, ShieldCheck, UserPlus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    id: "register",
    number: "01",
    title: "Register",
    actor: "Member Wallet",
    icon: UserPlus,
    summary: "User submits profile off-chain and signs IdentityContract.registerIdentity(offChainRefHash) in MetaMask.",
    onChain: "Stores wallet address, salted keccak256 reference hash, and Pending status.",
    offChain: "Name, email, and department remain encrypted/protected in MongoDB—never on-chain.",
  },
  {
    id: "approve",
    number: "02",
    title: "Approve",
    actor: "Admin Console",
    icon: ShieldCheck,
    summary: "Administrator reviews pending registration and signs approveIdentity(wallet) on-chain.",
    onChain: "Transitions identity from Pending to Active and emits IdentityApproved event.",
    offChain: "Zero Trust middleware verifies isActive(wallet) live on every protected API call.",
  },
  {
    id: "issue",
    number: "03",
    title: "Issue",
    actor: "Issuer Studio",
    icon: Award,
    summary: "Authorized issuer uploads document to IPFS and records its SHA-256 hash on CredentialContract.",
    onChain: "Stores documentHash, IPFS CID, expiry timestamp, and Active/Revoked status.",
    offChain: "Optional selective-disclosure claims and Merkle root let holders share minimal fields.",
  },
  {
    id: "verify",
    number: "04",
    title: "Verify",
    actor: "External Verifier",
    icon: Eye,
    summary: "Holder shares a time-limited QR link; any verifier checks live on-chain validity with zero account needed.",
    onChain: "Reads live CredentialContract.isValid(id) plus local browser SHA-256 file comparison.",
    offChain: "Delegation token grants time-bound read access and can be revoked anytime.",
  },
] as const;

export function HowItWorksFlow({ className }: { className?: string }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const reducedMotion = useReducedMotion();
  const active = STEPS[selectedIdx];
  const ActiveIcon = active.icon;

  return (
    <section aria-label="How TrustChain works" className={cn("space-y-5", className)}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isSelected = idx === selectedIdx;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              aria-pressed={isSelected}
              className={cn(
                "relative flex min-h-24 flex-col justify-between rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary bg-accent-bg/70 shadow-xs"
                  : "border-border bg-card hover:border-primary/50 hover:bg-secondary/40"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-primary tc-tabular">{step.number}</span>
                <Icon
                  className={cn("size-4", isSelected ? "text-primary" : "text-muted-foreground")}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-3 space-y-0.5">
                <p className="text-sm font-semibold text-foreground">{step.title}</p>
                <p className="text-xs text-muted-foreground">{step.actor}</p>
              </div>
              {isSelected && !reducedMotion && (
                <motion.span
                  layoutId="how-it-works-indicator"
                  className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary"
                  transition={{ duration: 0.2, ease: "easeOut" }}
                />
              )}
              {isSelected && reducedMotion && (
                <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" />
              )}
            </button>
          );
        })}
      </div>

      <div className="tc-card grid gap-4 md:grid-cols-12">
        <div className="md:col-span-5 space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent-border bg-accent-bg px-2.5 py-1 text-xs font-medium text-accent-foreground">
            <ActiveIcon className="size-3.5" aria-hidden="true" />
            <span>
              Step {active.number} · {active.title}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-foreground">{active.summary}</p>
        </div>

        <div className="md:col-span-7 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
              On-chain Guarantee
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">{active.onChain}</p>
          </div>
          <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
              Off-chain Privacy
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">{active.offChain}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
