import { useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/shared/PageHeader";
import { DocumentIntegrityChecker } from "@/components/shared/DocumentIntegrityChecker";

export function CheckPage() {
  const [params] = useSearchParams();
  const initialHash = params.get("hash") ?? undefined;

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Document Integrity Checker"
        description="Verify that a credential PDF or image matches its expected SHA-256 fingerprint locally in your browser."
        breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Integrity Checker" }]}
      />

      <div className="tc-card mx-auto max-w-3xl">
        <DocumentIntegrityChecker expectedHash={initialHash} />
      </div>
    </div>
  );
}
