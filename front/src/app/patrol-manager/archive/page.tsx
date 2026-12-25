"use client";

import { Suspense } from "react";

import { ReviewCenterView } from "@/components/patrol/ReviewCenterView";
import { PageSkeleton } from "@/components/patrol/ui";

export default function PatrolManagerArchivePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReviewCenterView mode="archive" />
    </Suspense>
  );
}
