"use client";

import type { OversightAnalysisTable } from "@/services/report-sources";

export function AnalysisTable({ table }: { table: OversightAnalysisTable }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-right text-xs">
        <thead>
          <tr>
            {table.headers.map((header) => (
              <th
                key={header}
                scope="col"
                className="border-b border-line px-3 py-2 font-semibold text-fg-muted"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-line last:border-b-0">
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className="whitespace-nowrap px-3 py-2 text-fg"
                >
                  {String(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
