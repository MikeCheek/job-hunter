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
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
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

function NavItem({
  item,
  collapsed,
}: {
  item: (typeof navigation)[number]
  collapsed?: boolean
}) {
  const pathname = usePathname()
  const isActive =
    item.href === "/"
      ? pathname === "/"
      : pathname.startsWith(item.href)

  const link = (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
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

export function Sidebar() {
  const { open, setOpen } = useSidebar()

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-50 lg:flex lg:w-60 lg:flex-col">
        <div className="flex flex-col gap-6 border-r border-sidebar-border bg-sidebar px-4 py-5">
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
        <SheetContent side="left" className="w-60 p-0">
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
