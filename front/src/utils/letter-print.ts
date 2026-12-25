"use client";

import { LETTER_CSS, LETTER_PRINT_CSS } from "@/utils/letter-style";
import { letterMarkup, type LetterModel } from "@/utils/review-letter";

const LETTER_FONT_FAMILY = "Nejat Letter B Nazanin";

/**
 * Probe the locally installed B Nazanin face.
 *
 * The font file is not redistributed, so printing depends on the user's machine.
 * The preview falls back to the next family in the stack; `missing` is what
 * blocks printing (the Word export still works and names the font in its style).
 */
export async function ensureLetterFont(): Promise<"ready" | "missing"> {
  try {
    if (typeof document === "undefined" || typeof FontFace === "undefined") {
      return "missing";
    }
    const regular = new FontFace(
      LETTER_FONT_FAMILY,
      'local("B Nazanin"), local("B Nazanin Regular"), local("BNazanin"), local("BNazanin Regular")',
      { style: "normal", weight: "400" },
    );
    await regular.load();
    document.fonts.add(regular);
    try {
      const bold = new FontFace(
        LETTER_FONT_FAMILY,
        'local("B Nazanin Bold"), local("BNazanin Bold"), local("BNazanin-Bold")',
        { style: "normal", weight: "700" },
      );
      await bold.load();
      document.fonts.add(bold);
    } catch {
      // Synthesize bold from the regular face when only that one is installed.
    }
    await document.fonts.ready;
    return "ready";
  } catch {
    return "missing";
  }
}

/**
 * Split the letter into measured A4 sheets.
 *
 * Print engines do not reliably repeat an HTML table header across native page
 * breaks, and they cannot repeat a header/footer image inside a single long
 * article. So the letter is laid out into explicit `210mm × 296.9mm` sheets in a
 * hidden meter: every sheet carries the letterhead and footer, every sheet's
 * table repeats the column header, and the signature travels with the last row
 * group. This mirrors the prototype's `paginate`.
 */
export function paginateLetter(letter: LetterModel): HTMLElement[] {
  const template = document.createElement("template");
  template.innerHTML = letterMarkup(letter);
  const article = template.content.firstElementChild as HTMLElement | null;
  if (!article) return [];
  const body = article.querySelector<HTMLElement>(".insurance-letter-body");
  const table = article.querySelector<HTMLTableElement>(".insurance-letter-table");
  if (!body || !table) return [];

  const blocks = [...body.children];
  const signature = blocks.pop();
  if (!signature) return [];
  const rows = [...table.tBodies[0].rows];
  const rowGroups: HTMLTableRowElement[][] = rows.slice(0, -2).map((row) => [
    row,
  ]);
  rowGroups.push(rows.slice(-2));
  const header = table.cloneNode(true) as HTMLTableElement;
  header.tBodies[0].replaceChildren();

  const meter = document.createElement("div");
  meter.className = "insurance-print-meter";
  meter.setAttribute("aria-hidden", "true");
  document.body.append(meter);
  try {
    const maxHeight = meter.getBoundingClientRect().height;
    const sheets: HTMLElement[] = [];
    let sheet!: HTMLElement;
    let content!: HTMLElement;

    function newSheet(): void {
      sheet = article!.cloneNode(false) as HTMLElement;
      sheet.classList.add("insurance-print-sheet");
      content = body!.cloneNode(false) as HTMLElement;
      sheet.append(
        article!.firstElementChild!.cloneNode(true),
        content,
        article!.lastElementChild!.cloneNode(true),
      );
      sheets.push(sheet);
      meter.replaceChildren(sheet);
    }

    const overflows = (): boolean =>
      sheet.getBoundingClientRect().height > maxHeight;

    function addBlock(block: Element): void {
      const hasContent = content.childElementCount > 0;
      content.append(block);
      if (hasContent && overflows()) {
        block.remove();
        newSheet();
        content.append(block);
      }
    }

    newSheet();
    for (const block of blocks) {
      if (block !== table) {
        addBlock(block);
        continue;
      }
      let currentTable = header.cloneNode(true) as HTMLTableElement;
      content.append(currentTable);
      for (const [index, group] of rowGroups.entries()) {
        const tbody = currentTable.tBodies[0];
        const hasPriorContent =
          content.children.length > 1 || tbody.rows.length > 0;
        const isLast = index === rowGroups.length - 1;
        tbody.append(...group);
        if (isLast) content.append(signature);
        if (!hasPriorContent || !overflows()) continue;
        group.forEach((row) => row.remove());
        if (isLast) signature.remove();
        if (!tbody.rows.length) currentTable.remove();
        newSheet();
        currentTable = header.cloneNode(true) as HTMLTableElement;
        currentTable.tBodies[0].append(...group);
        content.append(currentTable);
        if (isLast) content.append(signature);
      }
    }
    return sheets;
  } finally {
    meter.remove();
  }
}

const waitForImages = (doc: Document): Promise<void> =>
  Promise.all(
    Array.from(doc.images).map((image) =>
      image.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        })
    ),
  ).then(() => undefined);

/** Open the print window with the paginated sheets and trigger printing. */
export function printLetter(letter: LetterModel): boolean {
  const sheets = paginateLetter(letter);
  if (!sheets.length) return false;
  const win = window.open("", "_blank", "width=900,height=1200");
  if (!win) return false;
  const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<base href="${window.location.origin}/">
<title>نامه بیمه</title>
<style>${LETTER_CSS}</style>
<style>${LETTER_PRINT_CSS}</style>
</head>
<body>${sheets.map((sheet) => sheet.outerHTML).join("")}</body>
</html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
  void waitForImages(win.document).then(() => {
    win.focus();
    win.print();
  });
  return true;
}
