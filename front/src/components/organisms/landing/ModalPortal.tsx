"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Render a modal at `document.body`, not where it was written.
 *
 * Both landing modals are mounted inside a `<div className="relative z-10">`
 * that is itself inside a `<section>`. That `z-10` creates a stacking context,
 * so the modal's own `z-[10000]` is only comparable *inside* that context — and
 * any later section on the page that also sits at `z-10` paints over the whole
 * modal, backdrop included. A portal lifts the dialog out of the page's stacking
 * order entirely, which is the only fix that survives someone adding a section.
 *
 * The `mounted` flag keeps the first client render identical to the server's
 * (there is no `document` during SSR); the dialog is `dynamic(..., { ssr: false })`
 * anyway, so this costs one frame at most.
 */
export function ModalPortal({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) return null;
  return createPortal(children, document.body);
}
