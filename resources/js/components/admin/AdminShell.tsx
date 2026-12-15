import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { finq } from "@/lib/finance.functions";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, Activity, ChevronDown, ChevronRight, ExternalLink, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen, Search, Settings, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { myAccessQuery } from "@/lib/access.functions";
import { siteSettingsQuery } from "@/lib/site.functions";
import { adminBreadcrumbs, groupKeys, visibleAdminGroups, adminItemActive, adminItemPath, visibleAdminItems, type AdminItem, type AdminGroup } from "@/lib/admin-navigation";
import { useSignOut } from "@/hooks/use-sign-out";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function MiniMenuGroup({ group, items, active, close }: { group: AdminGroup; items: AdminItem[]; active: boolean; close: () => void }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinned = useRef(false);
  const cancelClose = () => { if (timer.current) clearTimeout(timer.current); };
  const show = () => { cancelClose(); setOpen(true); };
  const hide = () => { cancelClose(); if (!pinned.current) timer.current = setTimeout(() => setOpen(false), 250); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return <Popover open={open} onOpenChange={next => { pinned.current = next; cancelClose(); setOpen(next); }}>
    <PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label={group.label} title={group.label} onClick={event => { event.preventDefault(); pinned.current = true; show(); }} onPointerEnter={event => { if (event.pointerType === "mouse") show(); }} onPointerLeave={hide} className={`h-11 w-full ${active ? "bg-sidebar-accent text-primary-foreground" : "text-sidebar-foreground"}`}><group.icon className="h-5 w-5" /></Button></PopoverTrigger>
    <PopoverContent side="right" align="start" sideOffset={10} onPointerEnter={cancelClose} onPointerLeave={hide} onOpenAutoFocus={event => event.preventDefault()} aria-label={`${group.label} submenu`} className="w-64 max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-2">
      <p className="border-b border-border px-3 py-3 text-sm font-semibold">{group.label}</p>
      <nav className="space-y-1 pt-2" aria-label={`${group.label} links`}>{items.map(item => <MenuLink key={adminItemPath(item)} item={item} mini={false} close={() => { cancelClose(); setOpen(false); close(); }} />)}</nav>
    </PopoverContent>
  </Popover>;
}

function MenuLink({ item, mini, close }: { item: AdminItem; mini: boolean; close: () => void }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const active = adminItemActive(item, path);
  return <Button asChild variant="ghost" title={mini ? item.label : undefined} className={`admin-menu-link h-auto min-h-10 w-full ${mini ? "justify-center px-2" : "justify-start px-3"} ${active ? "bg-sidebar-accent text-primary-foreground" : "text-sidebar-foreground"}`}><Link to={item.to as any} activeOptions={{ exact: true }} activeProps={{}} params={(item.resource ? { resource: item.resource } : {}) as any} aria-current={active ? "page" : undefined} onClick={close}><item.icon className="h-4 w-4 shrink-0" />{!mini && <span className="min-w-0 whitespace-normal text-left text-[13px] leading-5">{item.label}</span>}</Link></Button>;
}

function MenuGroup({ group, items, mini, close, badge }: { group: AdminGroup; items: AdminItem[]; mini: boolean; close: () => void; badge?: number | undefined }) {
  const path = useRouterState({ select: s => s.location.pathname });
  const active = items.some(item => groupKeys(group).includes(item.resource || item.to) && adminItemActive(item, path));
  const [open, setOpen] = useState(active);
  useEffect(() => { if (active) setOpen(true); }, [path, active]);
  const leaves = (keys: string[]) => items.filter(item => keys.includes(item.resource || item.to));
  if (!group.children.length) return <div className="py-1">{leaves(group.keys).map(item => <MenuLink key={adminItemPath(item)} item={item} mini={mini} close={close} />)}</div>;
  if (mini) return <div className="py-1"><MiniMenuGroup group={group} items={leaves(groupKeys(group))} active={active} close={close} /></div>;
  return <div className="py-1"><Button variant="ghost" title={mini ? group.label : undefined} aria-label={group.label} aria-expanded={open} onClick={() => setOpen(!open)} className={`h-auto min-h-11 w-full gap-2 ${mini ? "justify-center px-2" : "justify-start px-3"} ${active ? "text-primary" : "text-sidebar-foreground"}`}><group.icon className="h-4 w-4 shrink-0" />{!mini && <><span className="min-w-0 flex-1 whitespace-normal text-left text-[13px] leading-5">{group.label}</span>{badge ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-primary-foreground" aria-label={`${badge} open`}>{badge}</span> : null}<ChevronDown className={`h-3 w-3 shrink-0 ${open ? "" : "-rotate-90"}`} /></>}</Button>{open && <div className={mini ? "space-y-1" : "ml-4 border-l border-border pl-2"}>{group.children.map(branch => <MenuBranch key={branch.label} label={branch.label} items={leaves(branch.keys)} mini={mini} close={close} />)}</div>}</div>;
}
function MenuBranch({ items, mini, close }: { label: string; items: AdminItem[]; mini: boolean; close: () => void }) {
 return <>{items.map(item => <MenuLink key={adminItemPath(item)} item={item} mini={mini} close={close} />)}</>;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { data: access } = useSuspenseQuery(myAccessQuery());
  const { data: settings } = useSuspenseQuery(siteSettingsQuery());
  const path = useRouterState({ select: (s) => s.location.pathname });
  const items = visibleAdminItems(access.permissions);
  const current = items.find((item) => adminItemActive(item, path));
  const groups = visibleAdminGroups(access.permissions);
  const crumbs = adminBreadcrumbs(path, access.permissions);
  const signOut = useSignOut();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [preferenceReady, setPreferenceReady] = useState(false);
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(`hatmee-admin-sidebar:${access.profile.id}`) === "collapsed"); setSearch(sessionStorage.getItem("hatmee-admin-menu-search") || ""); } catch {}
    setPreferenceReady(true);
  }, [access.profile.id]);
  useEffect(() => { if (preferenceReady) { try { localStorage.setItem(`hatmee-admin-sidebar:${access.profile.id}`, collapsed ? "collapsed" : "expanded"); sessionStorage.setItem("hatmee-admin-menu-search", search); } catch {} } }, [collapsed, search, preferenceReady, access.profile.id]);
  useEffect(() => {
    document.body.dataset["adminShell"] = "true";
    return () => { delete document.body.dataset["adminShell"]; };
  }, []);
  const searchBox = useRef<HTMLDivElement>(null);
  const results = items.filter(i => adminBreadcrumbs(adminItemPath(i), access.permissions).join(" ").toLowerCase().includes(search.toLowerCase()));
  useEffect(() => {
    const dismiss = (event: MouseEvent) => { if (!searchBox.current?.contains(event.target as Node)) setSearchOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setSearchOpen(false); if ((event.ctrlKey || event.metaKey) && event.key === "k") { event.preventDefault(); searchBox.current?.querySelector("input")?.focus(); setSearchOpen(true); } };
    document.addEventListener("mousedown", dismiss); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", dismiss); document.removeEventListener("keydown", escape); };
  }, []);
  useEffect(() => { setSearchOpen(false); setMobileOpen(false); }, [path]);
  const name = access.profile.full_name || "Admin";
  const ops = useQuery({ ...finq.ops(), refetchInterval: 60_000 }).data ?? {};
  const health = useQuery({ queryKey: ["admin", "health"], queryFn: async () => { const r = await fetch("/api/public/health", { cache: "no-store" }); return (await r.json()) as { ok: boolean; ms: number; at: string }; }, refetchInterval: 120_000, retry: false });
  const alerts = [{ k: "overdueTickets", l: "Overdue tickets", to: "/admin/support" }, { k: "unassignedTickets", l: "Unassigned tickets", to: "/admin/support" }, { k: "pendingRefunds", l: "Pending refunds", to: "/admin/payments" }, { k: "failedMessages", l: "Failed messages", to: "/admin/email-settings" }].filter(a => Number(ops[a.k] ?? 0) > 0 && items.some(i => i.to === a.to));
  const alertTotal = alerts.reduce((n, a) => n + Number(ops[a.k]), 0);
  const brand = <Link to="/admin" className="flex min-w-0 items-center gap-2" aria-label="Hatmee Admin overview">{settings?.logo_url ? <img src={settings.logo_url} alt={settings.site_name || "Hatmee IT Academy"} className="h-11 max-w-44 object-contain" /> : <span className="text-base font-bold text-foreground">Hatmee <span className="text-primary">Admin</span></span>}</Link>;
  const menu = (mini: boolean) => <nav aria-label="Admin navigation" className="px-2">{groups.map(g => <MenuGroup key={g.label} group={g} items={items} mini={mini} close={() => setMobileOpen(false)} badge={g.label === "Support Tickets" ? Number(ops["openTickets"] ?? 0) || undefined : undefined} />)}</nav>;
  return <div className={`admin-shell flex min-h-screen w-full bg-background ${collapsed ? "admin-collapsed" : ""}`}>
    <aside data-collapsed={collapsed} className="admin-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
      <div className="flex h-[72px] shrink-0 items-center justify-center px-3">{collapsed ? <Link to="/admin" aria-label="Admin overview" title="Admin overview" className="text-primary"><LayoutDashboard className="h-6 w-6" /></Link> : brand}</div>
      <div className="min-h-0 flex-1 overflow-y-auto" data-sidebar-menu>{menu(collapsed)}</div>
      <div className="space-y-2 p-3"><Button asChild variant="outline" className={`h-11 w-full ${collapsed ? "justify-center px-0" : "justify-between"}`} title="View website"><Link to="/" aria-label="View website">{!collapsed && <span>View Website</span>}<ExternalLink /></Link></Button>{!collapsed && <div className="admin-card flex items-center gap-3 px-3 py-2.5" title="Live check of the app and database"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 ${health.data?.ok ? "border-success text-success" : health.isPending ? "border-border text-muted-foreground" : "border-destructive text-destructive"}`}><Activity className="h-4 w-4" /></span><span className="min-w-0"><span className="block text-xs font-semibold">System status</span><span className="block truncate text-[11px] text-muted-foreground">{health.isPending ? "Checking…" : health.data?.ok ? `App & database online · ${health.data.ms} ms` : "Database check failed"}</span></span></div>}</div>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="scroll-surface sticky top-0 z-30 flex h-[72px] items-center gap-3 px-4 sm:px-6">
        <Button variant="ghost" size="icon" className="shrink-0 md:hidden" aria-label="Open admin menu" onClick={() => setMobileOpen(true)}><PanelLeftOpen /></Button>
        <div ref={searchBox} className="relative w-full min-w-0 max-w-[450px]">
          <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search admin menu" placeholder="Search anything... (courses, students, orders, etc.)" value={search} onFocus={() => setSearchOpen(true)} onChange={(e) => { setSearch(e.target.value); setSearchOpen(true); }} className="h-11 rounded-xl bg-card/70 pl-11 pr-16 text-xs" /><kbd className="pointer-events-none absolute right-3 top-2.5 hidden rounded-md border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:block">Ctrl K</kbd>
          {search && <Button variant="ghost" size="icon" className="absolute right-14 top-0.5 h-10 w-8" aria-label="Clear menu search" onClick={() => setSearch("")}><X /></Button>}
          {searchOpen && <div className="absolute right-0 top-12 z-50 max-h-80 w-full min-w-56 overflow-y-auto rounded-lg border border-border bg-popover p-2 shadow-surface" role="region" aria-label="Menu search results">{results.length ? results.map((i) => <MenuLink key={adminItemPath(i)} item={i} mini={false} close={() => { setSearchOpen(false); }} />) : <p className="p-3 text-xs text-muted-foreground">No matching sections.</p>}</div>}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="relative h-10 w-10 rounded-full" aria-label={`Notifications${alertTotal ? `, ${alertTotal} need attention` : ""}`}><Bell className="h-5 w-5" />{alertTotal > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-primary-foreground">{alertTotal}</span>}</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64"><DropdownMenuLabel>Needs attention</DropdownMenuLabel><DropdownMenuSeparator />{alerts.length ? alerts.map(a => <DropdownMenuItem key={a.k} asChild><Link to={a.to as any} className="flex justify-between"><span>{a.l}</span><span className="font-bold text-primary">{ops[a.k]}</span></Link></DropdownMenuItem>) : <p className="px-2 py-3 text-xs text-muted-foreground">Nothing needs attention right now.</p>}</DropdownMenuContent></DropdownMenu>
        <Button variant="outline" size="icon" className="hidden h-10 w-10 rounded-full md:inline-flex" title={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" className="shrink-0 gap-2 px-1.5" aria-label="Account menu"><span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-primary/50 bg-primary-soft text-primary text-xs font-bold">{name.slice(0, 2).toUpperCase()}</span><span className="hidden max-w-36 text-left xl:block"><span className="block truncate text-sm font-semibold">{name}</span><span className="mt-0.5 block truncate text-[11px] capitalize text-muted-foreground">{access.roles.map(r => r.replaceAll("_", " ")).join(", ")}</span></span><ChevronDown className="hidden sm:block" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-60"><DropdownMenuLabel className="break-words">{name}<p className="mt-1 text-xs font-normal text-muted-foreground">{access.roles.map((r) => r.replaceAll("_", " ")).join(", ")}</p></DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem asChild><Link to="/settings"><Settings />Account settings</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to="/dashboard"><LayoutDashboard />My dashboard</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to="/"><ExternalLink />View website</Link></DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onClick={signOut}><LogOut />Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        </div>
      </header>
      <main className="admin-content min-w-0 px-4 pb-6 pt-2 sm:px-6">{path !== "/admin" && crumbs.length > 0 && <div className="mb-4 max-w-[1440px] mx-auto"><nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-2 text-xs"><Link to="/admin" className="shrink-0 text-muted-foreground">Admin</Link>{crumbs.map((crumb, index) => <span key={crumb} className="flex min-w-0 items-center gap-2"><ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" /><span className={`truncate ${index === crumbs.length - 1 ? "font-medium" : "text-muted-foreground"}`}>{crumb}</span></span>)}</nav></div>}{children}</main>
    </div>
    <Sheet open={mobileOpen} onOpenChange={setMobileOpen}><SheetContent side="left" className="admin-dialog flex w-80 max-w-[90vw] flex-col bg-sidebar p-0"><SheetHeader className="border-b border-border px-5 py-6"><SheetTitle>Hatmee Admin</SheetTitle></SheetHeader><div className="min-h-0 flex-1 overflow-y-auto">{menu(false)}</div><Button variant="ghost" className="mx-4 mb-4 justify-start" onClick={signOut}><LogOut />Sign out</Button></SheetContent></Sheet>
  </div>;
}
