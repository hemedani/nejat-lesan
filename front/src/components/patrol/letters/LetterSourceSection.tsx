"use client";

import type { ReportDetailDoc, ReportSource } from "@/types/report-detail";
import {
  letterCanOpen,
  letterSourceInfo,
  letterSourceIncomplete,
  showLetterQuantity,
} from "@/utils/review-letter";

/**
 * The damage items recorded on the saved report, shown on eligible case pages
 * so a reviewer can see what the insurance letter will start from before
 * opening the editor. Renders nothing on ineligible cases.
 */
export function LetterSourceSection({
  report,
  source,
}: {
  report: ReportDetailDoc;
  source: ReportSource;
}) {
  if (!letterCanOpen(report, source)) return null;
  const info = letterSourceInfo(report, source);
  const incomplete = letterSourceIncomplete(info);
  const cause = info.cause.trim();

  return (
    <section className="rounded-2xl border border-line bg-surface/75 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg">اقلام خسارت ثبت‌شده</h2>
        {cause && (
          <span className="tint-amber rounded-full border border-tint-border bg-tint-soft px-2.5 py-0.5 text-[10px] text-tint-fg">
            {cause}
          </span>
        )}
      </div>

      {info.items.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <caption className="sr-only">اقلام خسارت ثبت‌شده</caption>
            <thead className="bg-surface-sunken text-fg-muted">
              <tr>
                <th scope="col" className="px-2.5 py-2 font-medium">شرح</th>
                <th scope="col" className="px-2.5 py-2 font-medium">واحد</th>
                <th scope="col" className="px-2.5 py-2 font-medium">مقدار</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {info.items.map((item, index) => (
                <tr key={`${item.sourceId}:${index}`}>
                  <td className="px-2.5 py-2 text-fg">
                    {item.description || "—"}
                  </td>
                  <td className="px-2.5 py-2 text-fg-muted">
                    {item.unit || "—"}
                  </td>
                  <td className="px-2.5 py-2 text-fg">
                    <bdi dir="ltr">
                      {item.quantity ? showLetterQuantity(item.quantity) : "—"}
                    </bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-fg-faint">
          خسارت ثبت شده است و فهرست اقلام نیاز به تکمیل دارد.
        </p>
      )}

      {incomplete && info.items.length > 0 && (
        <p className="tint-amber mt-3 rounded-xl border border-tint-border bg-tint-soft p-2.5 text-xs leading-6 text-tint-fg">
          خسارت ثبت شده است و فهرست اقلام کامل نیست. اقلام یا مشخصات کسری را در
          جدول نامه تکمیل کنید.
        </p>
      )}
    </section>
  );
}
