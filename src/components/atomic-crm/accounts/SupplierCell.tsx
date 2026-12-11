import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { CELL_LABELS, type Cell, type CellState } from "./accountsLogic";

const STYLES: Record<CellState, string> = {
  open: "text-muted-foreground/60 hover:bg-muted",
  direct: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  mine: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  check: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  blocked: "bg-zinc-800 text-white",
};

const CHOICES: CellState[] = ["open", "direct", "mine", "check", "blocked"];

interface SupplierCellProps {
  cell: Cell;
  groupName: string | null;
  disabled: boolean;
  onChange: (state: CellState) => void;
}

export const SupplierCell = ({
  cell,
  groupName,
  disabled,
  onChange,
}: SupplierCellProps) => {
  const why = cell.decision
    ? [cell.decision.detail, cell.decision.source, cell.decision.decided_on]
        .filter(Boolean)
        .join(" · ")
    : "No rule: open to approach";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        title={why}
        className={cn(
          "w-full min-w-20 cursor-pointer rounded px-2 py-1 text-xs font-medium",
          STYLES[cell.state],
        )}
      >
        {cell.state === "open" ? "·" : CELL_LABELS[cell.state]}
        {cell.inheritedFrom !== null && (
          <span className="block text-[10px] font-normal opacity-80">
            via {groupName ?? "group"}
          </span>
        )}
        {cell.unconfirmed && (
          <span className="ml-1" aria-label="not confirmed">
            ?
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center">
        {CHOICES.map((state) => (
          <DropdownMenuItem
            key={state}
            className="cursor-pointer"
            onClick={() => state !== cell.state && onChange(state)}
          >
            {CELL_LABELS[state]}
            {state === cell.state ? " ✓" : ""}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
