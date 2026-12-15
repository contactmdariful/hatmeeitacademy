import { Link } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { myAccessQuery } from "@/lib/access.functions";
import { dashboardPath } from "@/lib/access-rules";
import { BookOpen, ChevronDown, LayoutDashboard, LogOut, UserCog } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Single header profile button: opens Dashboard / Courses / Profile / Sign out. */
export function AccountMenu({ session, onSignOut, compact }: { session: Session; onSignOut: () => void; compact?: boolean }) {
  const {data:access}=useQuery(myAccessQuery());
  const meta = (session.user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const name = meta.full_name || meta.name || session.user.email?.split("@")[0] || "Student";
  const initial = name.trim().charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="group flex h-10 items-center gap-2 rounded-full border border-primary/30 bg-primary/10 pl-1 pr-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary"
        aria-label="Account menu"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{initial}</span>
        {!compact && <span className="max-w-28 truncate">{name}</span>}
        <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-2xl border-primary/20 bg-card/95 p-1.5 backdrop-blur-xl">
        <DropdownMenuLabel className="px-2.5 py-2">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{session.user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {access&&<DropdownMenuItem asChild className="cursor-pointer rounded-lg py-2"><Link to={dashboardPath(access.accessType)}><LayoutDashboard className="h-4 w-4" />Dashboard</Link></DropdownMenuItem>}
        {access?.accessType==="student"&&<DropdownMenuItem asChild className="cursor-pointer rounded-lg py-2"><Link to="/dashboard/courses"><BookOpen className="h-4 w-4" />My courses</Link></DropdownMenuItem>}
        <DropdownMenuItem asChild className="cursor-pointer rounded-lg py-2"><Link to="/settings"><UserCog className="h-4 w-4" />Profile settings</Link></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onSignOut} className="cursor-pointer rounded-lg py-2 text-destructive focus:text-destructive"><LogOut className="h-4 w-4" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
