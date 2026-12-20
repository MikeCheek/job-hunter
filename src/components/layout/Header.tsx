"use client"

import * as React from "react"
import { useEffect, useState, useMemo } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, Bell, User, Settings as SettingsIcon, Clock, AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLinkItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator as DialogSeparator } from "@/components/ui/separator"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useSidebar } from "@/components/layout/Sidebar"
import { computeCompletionItems, type ProfileCompletionData } from "@/components/profile/ProfileCompletionCard"
import { OpenRouterUsageIndicator } from "@/components/layout/OpenRouterUsageIndicator"
import { getToastHistory, subscribeToToastHistory, hydrateToastHistoryFromDb, type ToastHistoryEntry } from "@/lib/toast"

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/jobs": "Jobs",
  "/jobs/compare": "Compare Jobs",
  "/job-sources": "Job Sources",
  "/save": "Save Button",
  "/searches": "Searches",
  "/applications": "Applications",
  "/pipelines": "Pipelines",
  "/companies": "Companies",
  "/cv": "CV Builder",
  "/cover-letter": "Cover Letter",
  "/profile": "Profile",
  "/settings": "Settings",
}

function getPageTitle(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname]
  const segments = pathname.split("/").filter(Boolean)
  if (segments.length > 0) {
    const base = "/" + segments[0]
    if (pageTitles[base]) return pageTitles[base]
  }
  return "JobFinder"
}

interface ProfileInfo extends ProfileCompletionData {
  firstName?: string
  lastName?: string
  email?: string
  profilePictureUrl?: string
}

interface FollowUpNotification {
  id: string
  jobTitle: string
  company: string
  followUpDate: string
  overdue: boolean
}

const CLOSED_STATUSES = ["ACCEPTED", "REJECTED", "WITHDRAWN"]

function getInitials(firstName?: string, lastName?: string): string {
  const first = firstName?.[0] ?? ""
  const last = lastName?.[0] ?? ""
  const initials = `${first}${last}`.toUpperCase()
  return initials || "?"
}

export function Header() {
  const pathname = usePathname()
  const { setOpen } = useSidebar()
  const title = getPageTitle(pathname)

  const [profile, setProfile] = useState<ProfileInfo | null>(null)
  const [followUps, setFollowUps] = useState<FollowUpNotification[]>([])

  useEffect(() => {
    async function fetchProfile() {
      try {
        const res = await fetch("/api/profile")
        if (res.ok) {
          setProfile(await res.json())
        }
      } catch {
        // No profile yet — avatar just falls back to a generic icon
      }
    }
    async function fetchFollowUps() {
      try {
        const res = await fetch("/api/applications")
        if (!res.ok) return
        const applications: Array<{
          id: string
          status: string
          followUpDate: string | null
          job: { title: string; company: string }
        }> = await res.json()

        const now = new Date()
        const soon = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)

        const items: FollowUpNotification[] = applications
          .filter(
            (a) =>
              a.followUpDate &&
              !CLOSED_STATUSES.includes(a.status) &&
              new Date(a.followUpDate) <= soon
          )
          .map((a) => ({
            id: a.id,
            jobTitle: a.job.title,
            company: a.job.company,
            followUpDate: a.followUpDate as string,
            overdue: new Date(a.followUpDate as string) < now,
          }))
          .sort((a, b) => new Date(a.followUpDate).getTime() - new Date(b.followUpDate).getTime())

        setFollowUps(items)
      } catch {
        // Notifications just won't show follow-up reminders
      }
    }
    fetchProfile()
    fetchFollowUps()
  }, [pathname])

  const completionItems = useMemo(() => computeCompletionItems(profile), [profile])
  const completed = completionItems.filter((i) => i.done).length
  const completionPct = profile ? Math.round((completed / completionItems.length) * 100) : 0
  const profileIncomplete = profile !== null && completionPct < 100

  const notificationCount = followUps.length + (profileIncomplete ? 1 : 0)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [toastHistory, setToastHistory] = useState<ToastHistoryEntry[]>([])

  useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      setToastHistory(getToastHistory())
      hydrateToastHistoryFromDb()
    })
    return subscribeToToastHistory(setToastHistory)
  }, [])

  // SVG ring around the avatar showing profile completion %.
  const size = 36
  const strokeWidth = 2.5
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (completionPct / 100) * circumference

  return (
    <header className="sticky top-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-4 border-b pt-[env(safe-area-inset-top)] bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={() => setOpen(true)}
      >
        <Menu className="size-5" />
        <span className="sr-only">Toggle menu</span>
      </Button>

      <h1 className="text-lg font-semibold">{title}</h1>

      <div className="ml-auto flex items-center gap-2">
        <OpenRouterUsageIndicator />
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          onClick={() => setNotificationsOpen(true)}
        >
          <Bell className="size-4" />
          {notificationCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-medium text-destructive-foreground">
              {notificationCount > 9 ? "9+" : notificationCount}
            </span>
          )}
          <span className="sr-only">Notifications</span>
        </Button>
        <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen}>
          <DialogContent className="sm:max-w-md max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Notifications</DialogTitle>
            </DialogHeader>

            {notificationCount > 0 && (
              <div className="space-y-1.5">
                {profileIncomplete && (
                  <Link
                    href="/profile"
                    onClick={() => setNotificationsOpen(false)}
                    className="flex items-start gap-2 rounded-md p-2 text-sm hover:bg-accent"
                  >
                    <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span>Profile is {completionPct}% complete</span>
                      <span className="text-xs text-muted-foreground">
                        Fill in the rest for better AI-tailored results
                      </span>
                    </div>
                  </Link>
                )}
                {followUps.map((f) => (
                  <Link
                    key={f.id}
                    href={`/applications/${f.id}`}
                    onClick={() => setNotificationsOpen(false)}
                    className="flex items-start gap-2 rounded-md p-2 text-sm hover:bg-accent"
                  >
                    <Clock
                      className={cn(
                        "size-4 shrink-0 mt-0.5",
                        f.overdue ? "text-destructive" : "text-amber-600"
                      )}
                    />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="truncate">
                        {f.overdue ? "Follow-up overdue: " : "Follow up: "}
                        {f.jobTitle} at {f.company}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(f.followUpDate).toLocaleDateString()}
                      </span>
                    </div>
                  </Link>
                ))}
                <DialogSeparator className="my-2" />
              </div>
            )}

            <div className="space-y-1">
              <p className="px-2 text-xs font-medium text-muted-foreground">Recent activity</p>
              {toastHistory.length === 0 ? (
                <p className="px-2 py-4 text-center text-sm text-muted-foreground">
                  Nothing yet — notifications will appear here as they happen.
                </p>
              ) : (
                toastHistory.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2 rounded-md p-2 text-sm">
                    <span
                      className={cn(
                        "mt-1.5 size-1.5 rounded-full shrink-0",
                        entry.type === "error" && "bg-destructive",
                        entry.type === "success" && "bg-green-500",
                        entry.type === "warning" && "bg-amber-500",
                        (entry.type === "info" || entry.type === "message") && "bg-muted-foreground"
                      )}
                    />
                    <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                      <span className="break-words">{entry.message}</span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </DialogContent>
        </Dialog>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" className="rounded-full" />
            }
          >
            <div className="relative" style={{ width: size, height: size }}>
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="absolute inset-0 -rotate-90"
              >
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth={strokeWidth}
                />
                {profile && (
                  <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={completionPct === 100 ? "#16a34a" : "var(--primary)"}
                    strokeWidth={strokeWidth}
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    className="transition-all"
                  />
                )}
              </svg>
              <Avatar className="absolute inset-0 m-auto size-7">
                {profile?.profilePictureUrl && (
                  <AvatarImage src={profile.profilePictureUrl} alt="Profile photo" />
                )}
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {profile ? getInitials(profile.firstName, profile.lastName) : <User className="size-3.5" />}
                </AvatarFallback>
              </Avatar>
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="text-sm font-medium">
                    {profile?.firstName || profile?.lastName
                      ? `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim()
                      : "Your profile"}
                  </span>
                  {profile?.email && (
                    <span className="text-xs text-muted-foreground">{profile.email}</span>
                  )}
                  {profile && (
                    <span className="text-xs text-muted-foreground mt-0.5">
                      Profile {completionPct}% complete
                    </span>
                  )}
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLinkItem render={<Link href="/profile" />}>
              <User className="size-4" />
              Profile
            </DropdownMenuLinkItem>
            <DropdownMenuLinkItem render={<Link href="/settings" />}>
              <SettingsIcon className="size-4" />
              Settings
            </DropdownMenuLinkItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
