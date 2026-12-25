"use client";

import Cookies from "js-cookie";
import { AUTH_COOKIE } from "@/utils/auth-constants";
import { getPatrolErrorMessage, unwrapApiResponse } from "@/utils/api-response";
import { uploadKindFor } from "@/utils/review-upload";
import type { AttachmentDto } from "@/types/report-detail";

const UPLOAD_FAILED = "فایل انتخاب‌شده یافت نشد یا قابل پیوست نیست";

/**
 * Upload one review attachment through the app's existing multipart envelope.
 *
 * The proxy route forwards `file` + `lesan-body` to `file.uploadFile`, which
 * chooses the storage folder from `set.type` and returns the stored `file`
 * row — including the `path` that `href` in `attachment-viewer` reads. The row
 * is not linked to any report here: linking happens when the review patch
 * sends its id in `attachmentsIds`.
 */
export async function uploadReviewFile(file: File): Promise<AttachmentDto> {
  const type = uploadKindFor(file);
  const formData = new FormData();
  formData.append("file", file);
  formData.append(
    "lesan-body",
    JSON.stringify({
      service: "main",
      model: "file",
      act: "uploadFile",
      details: {
        set: { type },
        get: {
          _id: 1,
          name: 1,
          type: 1,
          size: 1,
          path: 1,
          category: 1,
          sequence: 1,
        },
      },
    }),
  );

  const token = Cookies.get(AUTH_COOKIE);
  let response: Response;
  try {
    response = await fetch("/api/proxy", {
      method: "POST",
      body: formData,
      headers: token ? { token } : undefined,
    });
  } catch (cause) {
    throw new Error(getPatrolErrorMessage(cause));
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(UPLOAD_FAILED);
  }

  let attachment: AttachmentDto;
  try {
    attachment = unwrapApiResponse<AttachmentDto>(payload);
  } catch (cause) {
    throw new Error(getPatrolErrorMessage(cause));
  }
  if (!attachment?._id) throw new Error(UPLOAD_FAILED);
  return attachment;
}
