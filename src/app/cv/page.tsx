"use client";

import { PageContainer } from "@/components/layout/PageContainer"
import { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import CvBuilder from "@/components/cv/CvBuilder";
import CvVersionsList from "@/components/cv/CvVersionsList";

export default function CvPage() {
  const router = useRouter();
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSaved = () => {
    setRefreshKey((k) => k + 1);
  };

  return (
    <PageContainer title="CV Builder" description="Create a CV and tailor versions to individual roles.">
      <Suspense fallback={null}>
        <CvBuilder onSaved={handleSaved} />
      </Suspense>

      <CvVersionsList
        refreshKey={refreshKey}
        onSelect={(id) => router.push(`/cv/${id}`)}
        onDownload={async (id) => {
          window.open(`/api/cv/${id}/download`, "_blank");
        }}
        onDelete={async (id) => {
          if (confirm("Are you sure you want to delete this version?")) {
            await fetch(`/api/cv/${id}`, { method: "DELETE" });
            setRefreshKey((k) => k + 1);
          }
        }}
      />
    </PageContainer>
  );
}
