import { FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Phones don't show a PDF inside a page, so they get a button that opens it.
export function PdfFrame({ src, title, className }: { src: string; title: string; className?: string }) {
  return (
    <>
      <iframe src={src} title={title} className={cn("h-[600px] w-full rounded-md border pointer-coarse:hidden", className)} />
      <div className="hidden min-h-48 flex-col items-center justify-center gap-3 rounded-md border bg-muted/50 p-6 pointer-coarse:flex">
        <FileText className="size-10 text-muted-foreground" />
        <Button render={<a href={src} target="_blank" rel="noopener" />} nativeButton={false}>
          Open the PDF
        </Button>
      </div>
    </>
  )
}
