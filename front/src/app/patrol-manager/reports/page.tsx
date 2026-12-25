import { redirect } from "next/navigation";

import { patrolManagerRoutes } from "@/utils/patrol-manager-routes";

export default function PatrolManagerReportsRedirect() {
  redirect(patrolManagerRoutes.root());
}
