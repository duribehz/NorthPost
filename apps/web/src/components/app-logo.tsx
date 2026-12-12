import { TreePine } from "lucide-react";
import { cn } from "cn";

/** NorthPost's mark: a pine tree on the primary color (Figma "Logo", type Mark). */
export function AppLogo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground",
        className,
      )}
    >
      <TreePine className="size-[18px]" />
    </span>
  );
}
