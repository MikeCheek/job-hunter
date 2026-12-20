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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

const navigation = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Profile", href: "/profile", icon: User },
  { name: "Jobs", href: "/jobs", icon: Search },
  { name: "Searches", href: "/searches", icon: ListChecks },
  { name: "Job Sources", href: "/job-sources", icon: Link2 },
  { name: "Save Button", href: "/save", icon: BookmarkPlus },
  { name: "Compare", href: "/jobs/compare", icon: GitCompareArrows },
  { name: "Applications", href: "/applications", icon: FileText },
  { name: "Pipelines", href: "/pipelines", icon: Workflow },
  { name: "Companies", href: "/companies", icon: Building2 },
  { name: "CV Builder", href: "/cv", icon: File },
  { name: "Cover Letter", href: "/cover-letter", icon: Mail },
  { name: "Settings", href: "/settings", icon: Settings },
]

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

function useIsActive() {
  const pathname = usePathname()
  return (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href))
}

function NavItem({
  item,
  collapsed,
}: {
  item: (typeof navigation)[number]
  collapsed?: boolean
}) {
  const isActive = useIsActive()(item.href)
  const { setOpen } = useSidebar()

  const link = (
    <Link
      href={item.href}
      onClick={() => setOpen(false)}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 pointer-coarse:py-2.5 text-sm font-medium transition-colors",
        isActive
          ? "bg-sidebar-accent text-sidebar-primary"
          : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
      )}
    >
      <item.icon className="size-4 shrink-0" />
      {!collapsed && <span>{item.name}</span>}
    </Link>
  )

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger render={<div />}>{link}</TooltipTrigger>
        <TooltipContent side="right">{item.name}</TooltipContent>
      </Tooltip>
    )
  }

  return link
}

function SidebarNav() {
  return (
    <nav className="flex flex-col gap-1 px-3">
      {navigation.map((item) => (
        <NavItem key={item.href} item={item} />
      ))}
    </nav>
  )
}

const BOTTOM = ["/", "/jobs", "/searches", "/applications"].map((href) => navigation.find((item) => item.href === href)!)

// On phones and tablets: the pages used most, under the thumb.
export function BottomNav() {
  const isActive = useIsActive()
  const { setOpen } = useSidebar()
  const style = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
  return (
    <nav
      aria-label="Main pages"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(3.75rem+env(safe-area-inset-bottom))] border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {BOTTOM.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? "page" : undefined}
          className={cn(style, isActive(item.href) ? "text-foreground" : "text-muted-foreground")}
        >
          <item.icon className="size-5" />
          {item.name}
        </Link>
      ))}
      <button type="button" onClick={() => setOpen(true)} className={cn(style, "text-muted-foreground")}>
        <Menu className="size-5" />
        More
      </button>
    </nav>
  )
}

export function Sidebar() {
  const { open, setOpen } = useSidebar()

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-50 lg:flex lg:w-60 lg:flex-col">
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto border-r border-sidebar-border bg-sidebar px-4 py-5">
          <Link href="/" className="flex items-center gap-2 px-3">
            <Briefcase className="size-5 text-sidebar-primary" />
            <span className="text-lg font-semibold text-sidebar-foreground">
              JobFinder
            </span>
          </Link>
          <SidebarNav />
        </div>
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 gap-0 overflow-y-auto p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          <SheetHeader className="border-b border-sidebar-border px-4 py-5">
            <SheetTitle className="flex items-center gap-2">
              <Briefcase className="size-5 text-sidebar-primary" />
              JobFinder
            </SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-6 px-4 py-4">
            <SidebarNav />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
