"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const PAGE_SIZES = [10, 25, 50, 100]

export function useListPagination<T>(items: readonly T[], resetKey: string, defaultSize = 25) {
  const [state, setState] = useState({ resetKey, page: 1, pageSize: defaultSize })
  const { pageSize } = state
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const page = state.resetKey === resetKey ? Math.min(state.page, pageCount) : 1
  if (state.resetKey !== resetKey || state.page !== page) {
    setState({ resetKey, page, pageSize })
  }

  const start = (page - 1) * pageSize
  const end = Math.min(start + pageSize, items.length)

  return {
    entries: items.slice(start, end),
    page,
    pageCount,
    pageSize,
    first: items.length ? start + 1 : 0,
    last: end,
    total: items.length,
    setPage: (next: number) => setState({ resetKey, page: Math.max(1, Math.min(next, pageCount)), pageSize }),
    setPageSize: (next: number) => setState({ resetKey, page: 1, pageSize: next }),
  }
}

interface ListPageSizeProps {
  pageSize: number
  setPageSize: (size: number) => void
  options?: readonly number[]
}

export function ListPageSize({ pageSize, setPageSize, options = PAGE_SIZES }: ListPageSizeProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      <span>Per page</span>
      <select
        aria-label="Entries per page"
        value={pageSize}
        onChange={(event) => setPageSize(Number(event.target.value))}
        className="min-h-9 rounded-lg border border-input bg-card px-2 text-foreground focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11"
      >
        {options.map((size) => <option key={size} value={size}>{size}</option>)}
      </select>
    </label>
  )
}

interface ListPaginationProps {
  label: string
  headingId: string
  page: number
  pageCount: number
  first: number
  last: number
  total: number
  setPage: (page: number) => void
}

export function ListPagination({ label, headingId, page, pageCount, first, last, total, setPage }: ListPaginationProps) {
  if (pageCount <= 1) return null

  function goTo(next: number) {
    if (next === page) return
    setPage(next)
    const heading = document.getElementById(headingId)
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: "start" })
  }

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2.5">
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        Showing {first === last ? first : `${first}\u2013${last}`} of {total}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => goTo(page - 1)}>
          <ChevronLeft />
        </Button>
        <form
          className="flex items-center gap-1.5 text-sm text-muted-foreground tabular-nums"
          onSubmit={(event) => {
            event.preventDefault()
            const next = Number(new FormData(event.currentTarget).get("page"))
            goTo(next)
          }}
        >
          <label className="flex items-center gap-1.5">
            Page
            <Input key={page} name="page" type="number" min={1} max={pageCount} defaultValue={page} required className="w-16" />
          </label>
          <span>of {pageCount}</span>
          <Button type="submit" variant="ghost" size="sm" aria-label="Go to page">Go</Button>
        </form>
        <Button type="button" variant="outline" size="icon" aria-label="Next page" disabled={page === pageCount} onClick={() => goTo(page + 1)}>
          <ChevronRight />
        </Button>
      </div>
    </nav>
  )
}
