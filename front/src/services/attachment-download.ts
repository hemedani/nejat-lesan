import type { AttachmentDto } from "@/types/report-detail";
import { href } from "@/components/report/attachment-viewer";
import { createZipBlob } from "@/utils/zip";

const safeName = (name: string): string =>
  name.replace(/[\\/:*?"<>|]/g, "_").trim() || "file";

const uniqueName = (name: string, used: Set<string>): string => {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  let counter = 2;
  let candidate = `${base} (${counter})${extension}`;
  while (used.has(candidate)) {
    counter += 1;
    candidate = `${base} (${counter})${extension}`;
  }
  used.add(candidate);
  return candidate;
};

/**
 * Fetch every attachment and hand the browser one archive.
 *
 * Files are served by the backend with `Access-Control-Allow-Origin: *`, so the
 * console origin can read the bytes directly; the archive is assembled with the
 * store-only writer in `utils/zip` rather than a dependency.
 */
export async function downloadAttachmentsZip(
  attachments: AttachmentDto[],
  archiveName = "attachments.zip",
): Promise<void> {
  const usable = attachments.filter((file) => file.name || file._id);
  if (!usable.length) {
    throw new Error("مستندی برای دانلود وجود ندارد");
  }

  const used = new Set<string>();
  const entries: Array<{ name: string; data: Uint8Array }> = [];
  for (const file of usable) {
    const response = await fetch(href(file));
    if (!response.ok) {
      throw new Error(
        `دریافت فایل «${file.name ?? file._id ?? ""}» ناموفق بود`,
      );
    }
    const data = new Uint8Array(await response.arrayBuffer());
    entries.push({
      name: uniqueName(safeName(file.name ?? file._id ?? "file"), used),
      data,
    });
  }

  const blob = createZipBlob(entries);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = archiveName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
