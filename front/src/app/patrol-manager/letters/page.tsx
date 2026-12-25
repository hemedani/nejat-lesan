"use client";

import { Suspense } from "react";

import { LettersIndexView } from "@/components/patrol/letters/LettersIndexView";
import { PageSkeleton } from "@/components/patrol/ui";

export default function PatrolManagerLettersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LettersIndexView />
    </Suspense>
  );
}
