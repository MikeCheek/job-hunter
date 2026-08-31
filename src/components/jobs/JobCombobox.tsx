"use client"

import { useState, useMemo } from "react"
import { Check, ChevronsUpDown, Star } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export interface ComboboxJob {
  id: string
  title: string
  company: string
  starred?: boolean
}

interface JobComboboxProps {
  jobs: ComboboxJob[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
}

export function JobCombobox({ jobs, value, onChange, placeholder = "Select a saved job" }: JobComboboxProps) {
  const [open, setOpen] = useState(false)

  const selected = jobs.find((j) => j.id === value)

  // Starred jobs first, so the ones you've flagged for quick access show
  // up at the top before you even start typing to search.
  const sortedJobs = useMemo(() => {
    return [...jobs].sort((a, b) => {
      if (!!a.starred !== !!b.starred) return a.starred ? -1 : 1
      return 0
    })
  }, [jobs])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
          />
        }
      >
        <span className="truncate text-left flex-1 min-w-0">
          {selected ? `${selected.title} at ${selected.company}` : placeholder}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search jobs by title or company..." />
          <CommandList>
            <CommandEmpty>No jobs found.</CommandEmpty>
            <CommandGroup>
              {sortedJobs.map((job) => (
                <CommandItem
                  key={job.id}
                  value={`${job.title} ${job.company}`}
                  onSelect={() => {
                    onChange(job.id)
                    setOpen(false)
                  }}
                >
                  <Check className={cn("size-4", value === job.id ? "opacity-100" : "opacity-0")} />
                  {job.starred && <Star className="size-3.5 fill-amber-500 text-amber-500 shrink-0" />}
                  <span className="truncate">
                    {job.title} at {job.company}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
