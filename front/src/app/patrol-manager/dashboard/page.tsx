import { redirect } from "next/navigation";

import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";

export default function PatrolManagerDashboardRedirect() {
  redirect(patrolManagerRoutes.root());
}
