"use client";

import { useState, Suspense } from "react";
import CvBuilder from "@/components/cv/CvBuilder";
import CvVersionsList from "@/components/cv/CvVersionsList";

export default function CvPage() {
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSaved = () => {
    setRefreshKey((k) => k + 1);
  };

  return (
    <div className="container mx-auto py-8 px-4 space-y-8">
      <div>
        <p className="text-muted-foreground">
          Create and customize your CV with AI assistance
        </p>
      </div>

      <Suspense fallback={null}>
        <CvBuilder onSaved={handleSaved} />
      </Suspense>

      <CvVersionsList
        refreshKey={refreshKey}
        onSelect={(id) => (window.location.href = `/cv/${id}`)}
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
    </div>
  );
}
