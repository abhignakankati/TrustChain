import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center sm:px-6">
      <div className="tc-card space-y-5">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-border bg-secondary text-primary">
          <Compass className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-muted-foreground">404</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Page not found</h1>
          <p className="text-sm text-muted-foreground">
            The TrustChain route you requested does not exist or has moved.
          </p>
        </div>
        <div className="flex justify-center gap-3">
          <Link to="/" className={cn(buttonVariants({ variant: "default" }))}>
            Back to TrustChain
          </Link>
          <Link to="/check" className={cn(buttonVariants({ variant: "outline" }))}>
            Document Checker
          </Link>
        </div>
      </div>
    </div>
  );
}
