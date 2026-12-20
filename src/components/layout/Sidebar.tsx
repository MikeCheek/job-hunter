"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Briefcase,
  LayoutDashboard,
  Search,
  FileText,
  File,
  Mail,
  User,
  Settings,
  Building2,
  GitCompareArrows,
  Workflow,
  Link2,
  BookmarkPlus,
  ListChecks,
  Menu,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

const navigation = [
  { title: "Workspace", items: [
    { name: "Dashboard", href: "/", icon: LayoutDashboard },
    { name: "Jobs", href: "/jobs", icon: Search },
    { name: "Applications", href: "/applications", icon: FileText },
    { name: "Searches", href: "/searches", icon: ListChecks },
  ] },
  { title: "Job search tools", items: [
    { name: "Compare Jobs", href: "/jobs/compare", icon: GitCompareArrows },
    { name: "Companies", href: "/companies", icon: Building2 },
    { name: "Job Sources", href: "/job-sources", icon: Link2 },
    { name: "Save Button", href: "/save", icon: BookmarkPlus },
    { name: "Pipelines", href: "/pipelines", icon: Workflow },
  ] },
  { title: "Profile & documents", items: [
    { name: "Profile", href: "/profile", icon: User },
    { name: "CV Builder", href: "/cv", icon: File },
    { name: "Cover Letter", href: "/cover-letter", icon: Mail },
    { name: "Settings", href: "/settings", icon: Settings },
  ] },
]

const items = navigation.flatMap((group) => group.items)

export function useCurrentNavigation() {
  const pathname = usePathname()
  return items.reduce<(typeof items)[number] | undefined>((current, item) => {
    const matches = pathname === item.href || pathname.startsWith(item.href + "/")
    return matches && (!current || item.href.length > current.href.length) ? item : current
  }, undefined)
}

interface SidebarContextValue {
  open: boolean
  setOpen: (open: boolean) => void
}

const SidebarContext = React.createContext<SidebarContextValue>({
  open: false,
  setOpen: () => {},
})

export function useSidebar() {
  return React.useContext(SidebarContext)
}

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  return (
    <SidebarContext.Provider value={{ open, setOpen }}>
      {children}
    </SidebarContext.Provider>
  )
}

function SidebarNav() {
  const current = useCurrentNavigation()
  const { setOpen } = useSidebar()

  return (
    <nav aria-label="All pages" className="flex flex-col gap-5">
      {navigation.map((group) => (
        <div key={group.title} className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{group.title}</p>
          {group.items.map((item) => {
            const active = current?.href === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11",
                  active ? "bg-sidebar-accent text-sidebar-primary" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
                )}
              >
                <item.icon className="size-4 shrink-0" />
                {item.name}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

export function BottomNav() {
  const current = useCurrentNavigation()
  const { open, setOpen } = useSidebar()
  const primaryItems = navigation[0].items
  const moreActive = open || Boolean(current && !primaryItems.some((item) => item.href === current.href))
  const itemStyle = "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold focus-visible:outline-2 focus-visible:outline-ring"
  const iconStyle = "grid h-7 w-11 place-items-center rounded-full"

  return (
    <nav
      aria-label="Main pages"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(3.75rem+env(safe-area-inset-bottom))] border-t bg-sidebar/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {primaryItems.map((item) => {
        const active = current?.href === item.href
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(itemStyle, active ? "text-primary" : "text-muted-foreground")}
          >
            <span className={cn(iconStyle, active && "bg-sidebar-accent")}><item.icon className="size-[18px]" /></span>
            {item.name}
          </Link>
        )
      })}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(itemStyle, moreActive ? "text-primary" : "text-muted-foreground")}
      >
        <span className={cn(iconStyle, moreActive && "bg-sidebar-accent")}><Menu className="size-[18px]" /></span>
        More
      </button>
    </nav>
  )
}

export function Sidebar() {
  const { open, setOpen } = useSidebar()

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-60 lg:flex-col">
        <div className="flex flex-1 flex-col gap-7 overflow-y-auto border-r border-sidebar-border bg-sidebar px-4 py-5">
          <Link href="/" className="flex w-fit items-center gap-3 rounded-lg px-2">
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Briefcase className="size-[18px]" /></span>
            <span className="text-lg font-semibold tracking-tight text-sidebar-foreground">JobFinder</span>
          </Link>
          <SidebarNav />
        </div>
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[min(20rem,90vw)] gap-0 overflow-y-auto bg-sidebar p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] [&_[data-slot=sheet-close]]:top-[calc(0.75rem+env(safe-area-inset-top))]">
          <SheetHeader className="border-b border-sidebar-border px-5 py-5">
            <SheetTitle>Explore JobFinder</SheetTitle>
          </SheetHeader>
          <div className="px-4 py-5">
            <SidebarNav />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
