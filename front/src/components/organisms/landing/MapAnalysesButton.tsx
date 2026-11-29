"use client";

import dynamic from "next/dynamic";
import React, { useState } from "react";

/**
 * The maps modal is ~15 KB of Persian copy plus the shared sample renderer, and
 * almost nobody opens it on the first scroll. Splitting it keeps that off the
 * landing page's critical path — the same reason `ChartShowcase` splits the
 * catalogue rather than importing it.
 */
const MapAnalysesModal = dynamic(
  () => import("./MapAnalysesModal").then((module) => module.MapAnalysesModal),
  { ssr: false },
);

export function MapAnalysesButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="group inline-flex items-center gap-2.5 rounded-xl border border-line bg-surface px-5 py-3 text-sm font-semibold text-fg transition-colors duration-200 hover:border-brand-border hover:bg-brand-soft hover:text-brand-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          strokeWidth={1.6}
          stroke="currentColor"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z"
          />
        </svg>
        <span>همهٔ امکانات نقشه</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          strokeWidth={2}
          stroke="currentColor"
          className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
        </svg>
      </button>

      {isOpen ? <MapAnalysesModal isOpen onClose={() => setIsOpen(false)} /> : null}
    </>
  );
}

export default MapAnalysesButton;
