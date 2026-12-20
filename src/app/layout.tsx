import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BottomNav, Sidebar, SidebarProvider } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { ProcessTrackerWidget } from "@/components/layout/ProcessTrackerWidget";
import { ServiceWorker } from "@/components/layout/ServiceWorker";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "JobFinder",
  description: "AI-Powered Job Search & Application Tracker",
  appleWebApp: { capable: true, title: "JobFinder", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#10161e",
  // Reaches the edges of the screen; the bars leave room for the notch.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full" suppressHydrationWarning>
        <TooltipProvider>
          <SidebarProvider>
            <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[110] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">Skip to content</a>
            <div className="flex min-h-dvh">
              <Sidebar />
              <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
                <Header />
                <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-20 pb-[calc(5rem+env(safe-area-inset-bottom))] focus:outline-none lg:pb-4">{children}</main>
              </div>
            </div>
            <BottomNav />
          </SidebarProvider>
        </TooltipProvider>
        <Toaster theme="dark" richColors position="top-right" />
        <ProcessTrackerWidget />
        <ServiceWorker />
      </body>
    </html>
  );
}
