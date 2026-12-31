import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LayoutDashboard, BookOpen, Route as PathIcon, Video, ClipboardList, Award, Receipt, LifeBuoy, Mail, Settings, LogOut, ExternalLink, ChevronDown, Heart, Search, Bell, Menu, Headphones, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { myAccessQuery } from "@/lib/access.functions";
import { siteSettingsQuery } from "@/lib/site.functions";
import { lq } from "@/lib/lms.functions";
import { pq } from "@/lib/public.functions";
import { studentFeedQuery } from "@/lib/student.functions";
import { useSignOut } from "@/hooks/use-sign-out";
import { AppDownloadPopup } from "./AppDownloadPopup";

const nav = [
 {to:"/dashboard",title:"Dashboard",icon:LayoutDashboard},{to:"/dashboard/courses",title:"My Courses",icon:BookOpen},{to:"/dashboard/learning-path",title:"Learning Path",icon:PathIcon},{to:"/dashboard/live-classes",title:"Live Classes",icon:Video},{to:"/dashboard/assignments",title:"Assignments",icon:ClipboardList},{to:"/dashboard/certificates",title:"Certificates",icon:Award},{to:"/orders",title:"My Orders",icon:Receipt},{to:"/support",title:"Support",icon:LifeBuoy},{to:"/dashboard/wishlist",title:"Wishlist",icon:Heart},{to:"/dashboard/rewards",title:"Rewards",icon:Award},{to:"/dashboard/messages",title:"Messages",icon:Mail},{to:"/settings",title:"Profile Settings",icon:Settings},
] as const;

export function StudentShell({ children }: { children: ReactNode }) {
 const {data:access}=useSuspenseQuery(myAccessQuery());const {data:site}=useSuspenseQuery(siteSettingsQuery());
 const {data:feed}=useQuery(studentFeedQuery());const unread=feed?.unread??0;
 const path=useRouterState({select:s=>s.location.pathname});const signOut=useSignOut();const [mobile,setMobile]=useState(false);
 useEffect(()=>{document.body.dataset["studentShell"]="true";return()=>{delete document.body.dataset["studentShell"];};},[]);
 const name=access.profile.full_name || "Student";
 const active=(to:string)=>path===to||(to==="/orders"&&path.startsWith("/orders/"))||(to==="/support"&&path.startsWith("/support/"));
 const menu=<nav aria-label="Student navigation" className="space-y-1.5 px-5">{nav.map(item=><Link key={item.to} to={item.to as any} activeOptions={{exact:true}} activeProps={{}} onClick={()=>setMobile(false)} aria-current={active(item.to)?"page":undefined} className="st-link"><item.icon className="h-5 w-5 shrink-0" strokeWidth={1.6} /><span className="min-w-0 flex-1 truncate">{item.title}</span>{item.to==="/dashboard/messages"&&unread>0&&<span className="grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-destructive-foreground">{unread>99?"99+":unread}</span>}</Link>)}</nav>;
 const help=<div className="st-card mx-5 mt-6 p-4"><div className="flex gap-3"><span className="st-tile h-11 w-11 shrink-0"><Headphones className="h-5 w-5" /></span><div className="min-w-0"><p className="text-sm font-semibold">Need Help?</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Get support from our team.</p></div></div><Button asChild className="mt-4 h-11 w-full rounded-xl bg-gradient-cta text-sm font-semibold"><Link to="/support" onClick={()=>setMobile(false)}>Contact Support</Link></Button></div>;
 const logo=site?.student_logo_url?<img src={site.student_logo_url} alt={site.site_name} className="h-12 w-auto max-w-[170px] object-contain" />:<span className="text-lg font-bold text-primary">Hatmee</span>;
 return <div className="student-shell flex min-h-screen w-full">
  {path==="/dashboard"&&<AppDownloadPopup />}
  <aside className="st-side sticky top-0 hidden h-dvh w-[236px] shrink-0 flex-col lg:flex">
   <Link to="/dashboard" className="flex h-[78px] items-center px-8" aria-label="Student dashboard">{logo}</Link>
   <div className="min-h-0 flex-1 overflow-y-auto pb-6 pt-6">{menu}{help}</div>
  </aside>
  <div className="min-w-0 flex-1">
   <header className="scroll-surface sticky top-0 z-30 flex h-[72px] items-center gap-3 px-4 sm:px-6">
    <Button variant="ghost" size="icon" className="shrink-0 lg:hidden" aria-label="Open student menu" onClick={()=>setMobile(true)}><Menu /></Button>
    <StudentSearch />
    <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
     <Button asChild variant="ghost" size="icon" className="relative" aria-label={unread?`${unread} unread messages`:"Messages"}><Link to="/dashboard/messages"><Bell className="h-5 w-5" />{unread>0&&<span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">{unread>9?"9+":unread}</span>}</Link></Button>
     <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" aria-label="Student account menu" className="h-12 gap-3 px-1.5">{access.profile.avatar_url?<img src={access.profile.avatar_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />:<span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">{name.slice(0,2).toUpperCase()}</span>}<span className="hidden min-w-0 text-left sm:block"><span className="block max-w-40 truncate text-sm font-semibold">{name}</span><span className="block text-xs font-normal text-muted-foreground">Student</span></span><ChevronDown className="hidden sm:block" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link to="/settings"><Settings />Profile Settings</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to="/"><ExternalLink />View website</Link></DropdownMenuItem>{access.permissions.includes("dashboard.view")&&<DropdownMenuItem asChild><Link to="/admin"><LayoutDashboard />Admin panel</Link></DropdownMenuItem>}<DropdownMenuItem onClick={signOut}><LogOut />Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    </div>
   </header>
   <main className="student-content min-w-0 px-4 pb-8 pt-2 sm:px-6">{children}</main>
  </div>
  <Sheet open={mobile} onOpenChange={setMobile}><SheetContent side="left" className="st-side flex w-[290px] max-w-[88vw] flex-col p-0"><SheetHeader className="px-8 py-5"><SheetTitle className="sr-only">Student menu</SheetTitle>{logo}</SheetHeader><div className="min-h-0 flex-1 overflow-y-auto pb-4">{menu}{help}</div><Button variant="ghost" className="m-3" onClick={signOut}><LogOut />Sign out</Button></SheetContent></Sheet>
 </div>;
}

/** Inline search across the student's own courses and the public catalog. */
function StudentSearch(){
 const [term,setTerm]=useState("");const [q,setQ]=useState("");const [open,setOpen]=useState(false);const navigate=useNavigate();const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{const t=setTimeout(()=>setQ(term.trim()),250);return()=>clearTimeout(t);},[term]);
 useEffect(()=>{const h=(e:MouseEvent)=>{if(box.current&&!box.current.contains(e.target as Node))setOpen(false);};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h);},[]);
 const {data:mine}=useQuery(lq.myCourses());
 const {data:pub}=useQuery({...pq.search(q),enabled:q.length>=2,placeholderData:keepPreviousData});
 const low=q.toLowerCase();
 const own=q.length>=2?(mine??[]).filter(c=>c.active&&c.course.title.toLowerCase().includes(low)).slice(0,4):[];
 const ownSlugs=new Set(own.map(c=>c.course.slug));
 const other=q.length>=2?(pub?.courses??[]).filter(c=>!ownSlugs.has(c.slug)).slice(0,5):[];
 const go=(fn:()=>void)=>{fn();setOpen(false);setTerm("");};
 return <div ref={box} className="relative min-w-0 flex-1 sm:max-w-[420px]">
  <form onSubmit={e=>{e.preventDefault();const a=own[0],b=other[0];if(a)go(()=>navigate({to:"/learn/$slug",params:{slug:a.course.slug}}));else if(b)go(()=>navigate({to:"/courses/$slug",params:{slug:b.slug}}));}} className="flex h-11 items-center gap-3 rounded-xl border border-border/70 bg-card/60 px-4">
   <Search className="h-4 w-4 shrink-0 text-muted-foreground" /><input value={term} onFocus={()=>setOpen(true)} onChange={e=>{setTerm(e.target.value);setOpen(true);}} placeholder="Search for courses, lessons, or anything..." aria-label="Search courses" className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
  </form>
  {open&&q.length>=2&&<div className="st-card absolute left-0 right-0 top-12 z-40 max-h-[60vh] overflow-y-auto p-2">
   {!own.length&&!other.length&&<p className="px-3 py-6 text-center text-sm text-muted-foreground">No results for “{q}”.</p>}
   {own.length>0&&<p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">My courses</p>}
   {own.map(c=><Link key={c.id} to="/learn/$slug" params={{slug:c.course.slug}} onClick={()=>go(()=>{})} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-primary/10"><span className="truncate">{c.course.title}</span><ArrowRight className="h-4 w-4 shrink-0 text-primary" /></Link>)}
   {other.length>0&&<p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">All courses</p>}
   {other.map(c=><Link key={c.id} to="/courses/$slug" params={{slug:c.slug}} onClick={()=>go(()=>{})} className="block truncate rounded-lg px-3 py-2.5 text-sm hover:bg-primary/10">{c.title}</Link>)}
  </div>}
 </div>;
}
