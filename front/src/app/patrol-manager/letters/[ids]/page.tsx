"use client";

import { Suspense } from "react";

import { InsuranceLetterView } from "@/components/patrol/letters/InsuranceLetterView";
import { PageSkeleton } from "@/components/patrol/ui";

export default function PatrolManagerInsuranceLetterPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InsuranceLetterView />
    </Suspense>
  );
}
