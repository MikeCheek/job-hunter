import { cn } from "@/lib/utils"

interface PageContainerProps {
  title: string
  description?: string
  children: React.ReactNode
  actions?: React.ReactNode
  className?: string
}

export function PageContainer({
  title,
  description,
  children,
  actions,
  className,
}: PageContainerProps) {
  return (
    <div className={cn("mx-auto flex w-full max-w-[90rem] flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-7 lg:px-9 lg:py-8", className)}>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="wrap-break-word text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          {description && (
            <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-muted-foreground">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  )
}
