"use client";

import { Suspense } from "react";

import { AdminHistoryView } from "@/components/patrol/admin/AdminHistoryView";
import { PageSkeleton } from "@/components/patrol/ui";

export default function PatrolManagerAdminHistoryPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminHistoryView />
    </Suspense>
  );
}
