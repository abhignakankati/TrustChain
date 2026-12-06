import { useMemo, useState } from "react";
import { hierarchy, tree } from "d3-hierarchy";
import { Eye, EyeOff, Lock, Unlock } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { CredentialClaim } from "@/api/schemas";
import { shortenHex } from "./AddressChip";
import { cn } from "@/lib/utils";

interface MerkleNodeDatum {
  id: string;
  label: string;
  kind: "root" | "branch" | "leaf";
  claimKey?: string;
  hashPreview: string;
  children?: MerkleNodeDatum[];
}

function pseudoHash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `0x${(h >>> 0).toString(16).padStart(8, "0")}…`;
}

export function MerkleTreeView({
  claims,
  merkleRoot,
  initialDisclosed,
  onDisclosedChange,
  readOnly = false,
  className,
}: {
  claims: CredentialClaim[];
  merkleRoot?: string;
  initialDisclosed?: string[];
  onDisclosedChange?: (keys: string[]) => void;
  readOnly?: boolean;
  className?: string;
}) {
  const [disclosed, setDisclosed] = useState<string[]>(
    () => initialDisclosed ?? claims.slice(0, 2).map((c) => c.key)
  );

  const toggleClaim = (key: string) => {
    if (readOnly) return;
    const next = disclosed.includes(key)
      ? disclosed.filter((k) => k !== key)
      : [...disclosed, key];
    setDisclosed(next);
    onDisclosedChange?.(next);
  };

  const layout = useMemo(() => {
    const leaves: MerkleNodeDatum[] = claims.map((c) => ({
      id: `leaf-${c.key}`,
      label: c.label,
      kind: "leaf",
      claimKey: c.key,
      hashPreview: pseudoHash(`${c.key}:${c.value}`),
    }));

    const mid = Math.ceil(leaves.length / 2);
    const leftBranch: MerkleNodeDatum = {
      id: "branch-left",
      label: "Identity Hash",
      kind: "branch",
      hashPreview: pseudoHash("left:" + leaves.slice(0, mid).map((l) => l.id).join(",")),
      children: leaves.slice(0, mid),
    };
    const rightBranch: MerkleNodeDatum | null =
      leaves.slice(mid).length > 0
        ? {
            id: "branch-right",
            label: "Credential Hash",
            kind: "branch",
            hashPreview: pseudoHash("right:" + leaves.slice(mid).map((l) => l.id).join(",")),
            children: leaves.slice(mid),
          }
        : null;

    const rootDatum: MerkleNodeDatum = {
      id: "root",
      label: "Merkle Root",
      kind: "root",
      hashPreview: merkleRoot ? shortenHex(merkleRoot, 6, 4) : pseudoHash("root"),
      children: rightBranch ? [leftBranch, rightBranch] : [leftBranch],
    };

    const rootNode = hierarchy(rootDatum);
    const treeLayout = tree<MerkleNodeDatum>().size([520, 210]);
    return treeLayout(rootNode);
  }, [claims, merkleRoot]);

  const activeSet = new Set(disclosed);

  const isNodeHighlighted = (datum: MerkleNodeDatum, descendantLeaves: string[]) => {
    if (datum.kind === "root") return disclosed.length > 0;
    if (datum.kind === "leaf") return datum.claimKey ? activeSet.has(datum.claimKey) : false;
    return descendantLeaves.some((k) => activeSet.has(k));
  };

  const getDescendantClaimKeys = (node: ReturnType<typeof layout.descendants>[number]): string[] => {
    return node
      .leaves()
      .map((l) => l.data.claimKey)
      .filter((k): k is string => Boolean(k));
  };

  return (
    <div className={cn("grid gap-5 lg:grid-cols-12", className)}>
      <div className="lg:col-span-7 space-y-3">
        <div className="overflow-x-auto rounded-xl border border-border bg-secondary/30 p-3">
          <svg
            viewBox="0 0 560 270"
            className="w-full min-w-[440px]"
            role="img"
            aria-label="Merkle tree selective disclosure diagram"
          >
            <g transform="translate(20, 26)">
              {layout.links().map((link) => {
                const targetKeys = getDescendantClaimKeys(link.target);
                const highlighted = targetKeys.some((k) => activeSet.has(k));
                return (
                  <path
                    key={`${link.source.data.id}-${link.target.data.id}`}
                    d={`M ${link.source.x} ${link.source.y} C ${link.source.x} ${(link.source.y + link.target.y) / 2}, ${link.target.x} ${(link.source.y + link.target.y) / 2}, ${link.target.x} ${link.target.y}`}
                    fill="none"
                    stroke={highlighted ? "var(--primary)" : "var(--border)"}
                    strokeWidth={highlighted ? 2.25 : 1.5}
                    strokeDasharray={highlighted ? undefined : "4 3"}
                    style={{ transition: "stroke 200ms ease-out" }}
                  />
                );
              })}

              {layout.descendants().map((node) => {
                const keys = getDescendantClaimKeys(node);
                const active = isNodeHighlighted(node.data, keys);
                const isLeaf = node.data.kind === "leaf";
                return (
                  <g
                    key={node.data.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    className={isLeaf && !readOnly ? "cursor-pointer" : undefined}
                    onClick={() => isLeaf && node.data.claimKey && toggleClaim(node.data.claimKey)}
                  >
                    <rect
                      x={-48}
                      y={-18}
                      width={96}
                      height={36}
                      rx={8}
                      fill={active ? "var(--accent-bg)" : "var(--card)"}
                      stroke={active ? "var(--primary)" : "var(--border)"}
                      strokeWidth={active ? 1.75 : 1}
                    />
                    <text
                      y={-2}
                      textAnchor="middle"
                      className="fill-foreground text-[10px] font-semibold"
                    >
                      {node.data.label.length > 14 ? `${node.data.label.slice(0, 12)}…` : node.data.label}
                    </text>
                    <text
                      y={11}
                      textAnchor="middle"
                      className="fill-muted-foreground font-mono text-[9px]"
                    >
                      {node.data.hashPreview}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {!readOnly && (
          <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
            <p className="text-xs font-medium text-muted-foreground">Select claims to disclose to the verifier</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {claims.map((claim) => {
                const checked = activeSet.has(claim.key);
                return (
                  <label
                    key={claim.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs cursor-pointer hover:bg-muted/40"
                  >
                    <span className="font-medium text-foreground">{claim.label}</span>
                    <Switch
                      checked={checked}
                      onCheckedChange={() => toggleClaim(claim.key)}
                      aria-label={`Disclose ${claim.label}`}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-5 rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Verifier preview</h3>
          <span className="text-xs text-muted-foreground tc-tabular">
            {disclosed.length} of {claims.length} disclosed
          </span>
        </div>
        <ul className="space-y-2">
          {claims.map((claim) => {
            const visible = activeSet.has(claim.key);
            return (
              <li
                key={claim.key}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs",
                  visible
                    ? "border-accent-border bg-accent-bg/60 text-foreground"
                    : "border-border bg-muted/40 text-muted-foreground"
                )}
              >
                <div className="min-w-0">
                  <p className="font-medium flex items-center gap-1.5">
                    {visible ? <Eye className="size-3.5 text-primary" /> : <EyeOff className="size-3.5" />}
                    <span>{claim.label}</span>
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px]">
                    {visible ? claim.value : "•••••••••••••••• (Merkle proof withheld)"}
                  </p>
                </div>
                {visible ? (
                  <Unlock className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                ) : (
                  <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
