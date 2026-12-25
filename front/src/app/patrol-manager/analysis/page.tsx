"use client";

import { Suspense } from "react";

import { ReviewAnalysisView } from "@/components/patrol/analysis/ReviewAnalysisView";
import { PageSkeleton } from "@/components/patrol/ui";

export default function PatrolManagerAnalysisPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReviewAnalysisView />
    </Suspense>
  );
}
