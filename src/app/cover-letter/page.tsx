"use client";

import { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import CoverLetterBuilder from "@/components/cover-letter/CoverLetterBuilder";
import CoverLetterVersionsList from "@/components/cover-letter/CoverLetterVersionsList";

export default function CoverLetterPage() {
  const router = useRouter();
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSaved = () => {
    setRefreshKey((k) => k + 1);
  };

  return (
    <div className="container mx-auto py-8 px-4 space-y-8">
      <div>
        <p className="text-muted-foreground">
          Create and customize your cover letter with AI assistance
        </p>
      </div>

      <Suspense fallback={null}>
        <CoverLetterBuilder onSaved={handleSaved} />
      </Suspense>

      <CoverLetterVersionsList
        refreshKey={refreshKey}
        onSelect={(id) => router.push(`/cover-letter/${id}`)}
        onDownload={async (id) => {
          window.open(`/api/cover-letter/${id}/download`, "_blank");
        }}
        onDelete={async (id) => {
          if (confirm("Are you sure you want to delete this version?")) {
            await fetch(`/api/cover-letter/${id}`, { method: "DELETE" });
            setRefreshKey((k) => k + 1);
          }
        }}
      />
    </div>
  );
}
