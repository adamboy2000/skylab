import { CloudSun, Grid3x3, Moon, Sun } from "lucide-react";
import { LogoMark } from "@/components/LogoMark";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type Tool = "skys" | "mosaics";

type Props = {
  tool: Tool;
  setTool: (t: Tool) => void;
  uiMode: "light" | "dark";
  setUiMode: (m: "light" | "dark") => void;
};

export function AppHeader({ tool, setTool, uiMode, setUiMode }: Props) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 bg-background/80 px-5 backdrop-blur">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-foreground text-background">
            <LogoMark className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">Skylab</span>
        </div>

        <nav className="flex items-center gap-1 rounded-md bg-secondary p-1">
          <ToolTab
            active={tool === "skys"}
            onClick={() => setTool("skys")}
            icon={<CloudSun className="h-3.5 w-3.5" />}
            label="Skys"
          />
          <ToolTab
            active={tool === "mosaics"}
            onClick={() => setTool("mosaics")}
            icon={<Grid3x3 className="h-3.5 w-3.5" />}
            label="Mosaics"
          />
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setUiMode(uiMode === "light" ? "dark" : "light")}
          aria-label="Toggle UI theme"
        >
          {uiMode === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </Button>
      </div>
    </header>
  );
}

function ToolTab({
  active,
  onClick,
  icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:bg-background/40 hover:text-foreground",
      )}
    >
      {icon}
      {label}
      {badge && (
        <span className="rounded-sm bg-muted px-1 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground">
          {badge}
        </span>
      )}
    </button>
  );
}
