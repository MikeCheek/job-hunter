"use client";

import { PageContainer } from "@/components/layout/PageContainer"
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
    <PageContainer title="Cover Letter" description="Create a cover letter tailored to a role and manage saved versions.">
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
    </PageContainer>
  );
}
