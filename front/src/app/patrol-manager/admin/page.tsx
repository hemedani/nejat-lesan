"use client";

import { Suspense } from "react";

import { AdminView } from "@/components/patrol/admin/AdminView";
import { PageSkeleton } from "@/components/patrol/ui";

export default function PatrolManagerAdminPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminView />
    </Suspense>
  );
}
