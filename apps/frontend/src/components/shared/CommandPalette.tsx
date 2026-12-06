import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Moon, Sun, Search } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useIdentity } from "@/hooks/useIdentity";
import { getNavGroupsForUser } from "@/components/layout/navigation";

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { isAuthenticated, signOut } = useAuth();
  const { data: identity } = useIdentity();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const groups = getNavGroupsForUser({
    isAuthenticated,
    status: identity?.status,
    role: identity?.role,
  });

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search & Command Palette"
      description="Jump to TrustChain pages or run quick actions"
    >
      <Command>
        <CommandInput placeholder="Search pages, actions, or security tools…" />
        <CommandList>
          <CommandEmpty>No matching pages or commands.</CommandEmpty>

          {groups.map((group) => (
            <CommandGroup key={group.label} heading={group.label}>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem key={item.to} onSelect={() => go(item.to)}>
                    <Icon className="size-4 text-muted-foreground" />
                    <span>{item.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}

          <CommandGroup heading="Actions" className="mt-1 border-t border-border/60 pt-1">
            <CommandItem
              onSelect={() => {
                toggleTheme();
                onOpenChange(false);
              }}
            >
              {resolvedTheme === "dark" ? (
                <Sun className="size-4 text-muted-foreground" />
              ) : (
                <Moon className="size-4 text-muted-foreground" />
              )}
              <span>Switch to {resolvedTheme === "dark" ? "Light" : "Dark"} Theme</span>
            </CommandItem>
            {isAuthenticated && (
              <CommandItem
                onSelect={() => {
                  signOut();
                  onOpenChange(false);
                  navigate("/");
                }}
              >
                <Search className="size-4 text-muted-foreground" />
                <span>Sign out wallet session</span>
                <CommandShortcut>Esc</CommandShortcut>
              </CommandItem>
            )}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
