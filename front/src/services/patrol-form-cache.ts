import {
  getPatrolForm,
  type PatrolFormPayload,
} from "@/app/actions/form_definition/getForPatrol";
import type { ReportSource } from "@/types/report-detail";

/**
 * One `getForPatrol` read per form per session.
 *
 * Both the editable form tabs (`FormAnswersEditor`) and the read-only overview
 * below the documents need the same definition plus its reference-option lists.
 * They mount together on the report page, so without a shared promise the page
 * would ask the server for the very same form twice on every load.
 *
 * Two lookups share the same cache:
 * - a report that carries `form_definition_id` asks for that exact definition;
 * - a legacy report without one asks for the organization's **active** form,
 *   which is the definition its form tabs are rebuilt against.
 *
 * `roadId` lets a global reviewer (Manager/Ghost) resolve the owning
 * organization of an older report whose `organization` snapshot is missing.
 *
 * A failed read is evicted rather than cached: a transient error must not turn
 * every later visit into a permanently definition-less report.
 */
const cache = new Map<string, Promise<PatrolFormPayload | undefined>>();

export function loadPatrolForm(args: {
  formKind: ReportSource;
  definitionId?: string;
  orgId?: string;
  roadId?: string;
}): Promise<PatrolFormPayload | undefined> {
  const key = `${args.formKind}:${args.definitionId ?? "active"}:${
    args.orgId ?? ""
  }:${args.roadId ?? ""}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const promise = getPatrolForm({
    set: {
      formKind: args.formKind,
      ...(args.definitionId ? { definitionId: args.definitionId } : {}),
      ...(args.orgId ? { orgId: args.orgId } : {}),
      ...(args.roadId ? { roadId: args.roadId } : {}),
    } as never,
  })
    .then((result) => {
      if (!result.success || !result.body?.form) {
        cache.delete(key);
        return undefined;
      }
      return result.body;
    })
    .catch(() => {
      cache.delete(key);
      return undefined;
    });

  cache.set(key, promise);
  return promise;
}
