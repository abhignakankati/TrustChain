import { ShieldAlert, Signature } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function StepUpDialog({
  open,
  onOpenChange,
  actionTitle,
  reason,
  riskNote,
  isPending = false,
  error,
  onConfirmSignature,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionTitle: string;
  reason: string;
  riskNote?: string;
  isPending?: boolean;
  error?: string | null;
  onConfirmSignature: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5 text-warning-foreground">
            <div className="flex size-9 items-center justify-center rounded-full border border-warning-border bg-warning-bg">
              <ShieldAlert className="size-4" aria-hidden="true" />
            </div>
            <DialogTitle>Step-up verification required</DialogTitle>
          </div>
          <DialogDescription className="pt-1">
            Zero Trust policy requires a fresh wallet signature before executing{" "}
            <strong className="font-medium text-foreground">{actionTitle}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 rounded-xl border border-border bg-secondary/50 p-3.5 text-xs">
          <div>
            <p className="font-medium text-foreground">Why this check is triggered</p>
            <p className="mt-0.5 text-muted-foreground">{reason}</p>
          </div>
          {riskNote && (
            <div className="border-t border-border/70 pt-2">
              <p className="font-medium text-foreground">Policy note</p>
              <p className="mt-0.5 text-muted-foreground">{riskNote}</p>
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="tc-alert-error text-xs">
            {error}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={onConfirmSignature} disabled={isPending}>
            <Signature className="size-4" aria-hidden="true" />
            {isPending ? "Awaiting MetaMask…" : "Sign & Continue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
