export function unwrapApiResponse<T>(response: unknown): T {
  const value = response as { success?: boolean; body?: T & { message?: string } };
  if (!value?.success) throw new Error(value?.body?.message || "خطا در دریافت اطلاعات");
  return value.body as T;
}

/**
 * Lesan `get` actions resolve to a one-element array (`aggregation().toArray()`),
 * while the UI consumes a single record (mirrors the `getUser` action which
 * already returns the item directly). Normalize the raw response body to its
 * first item, preserving `success` and error payloads untouched.
 */
export function asSingleItemResponse(response: unknown): unknown {
  const value = response as { success?: boolean; body?: unknown };
  if (value?.success && Array.isArray(value.body)) {
    return { ...value, body: value.body[0] ?? null };
  }
  return response;
}

export function getPatrolErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  // `grantAccess` در بک‌اند رشته‌ی انگلیسی می‌دهد، و بدون این شاخه هر
  // اکشنِ سطح‌بسته با پیامِ بی‌معنای «خطایی رخ داد» به کاربر می‌رسد — طوری که
  // اصلاً معلوم نمی‌شود مشکل سطحِ دسترسی بوده نه داده.
  if (message.includes("You cant do this")) return "شما اجازه این عملیات را ندارید.";
  if (message.includes("ماژول")) return "این بخش برای این نصب/سازمان فعال نیست.";
  // Superadmin (FR-019/FR-020) refusals: these are already complete Persian
  // sentences from the backend policy, and the generic branches below would
  // mangle them ("یافت نشد" → report-not-found, "دلیل" → return reason).
  const adminPassThrough = [
    "ثبت دلیل الزامی است",
    "بایگانی‌شده",
    "قابل شماره‌گذاری نیست",
    "شماره معتبر",
    "شماره جدید",
    "پیشوند",
    "شماره ترتیبی",
    "نام کاربر",
    "نقش کاربر",
    "کاربر یافت نشد",
    "محدوده مدیریت مرکز بررسی",
    "فهرست نهایی",
    "مقدار فهرست",
    "این مقدار قبلاً در فهرست",
    "فهرست پایه نامعتبر",
    "متن یادداشت",
  ];
  if (adminPassThrough.some((fragment) => message.includes(fragment))) {
    return message;
  }
  const reviewEditPassThrough = [
    "هم‌زمان",
    "ویرایش فیلدهای گزارش",
    "ویرایش مستندات",
    "هیچ تغییری",
    "در ویرایش بررسی",
    "فایل انتخاب‌شده",
    "مختصات",
    "متر باید",
    "تعداد فوتی",
    "ویرایش گزارش انجام نشد",
    "پاسخ‌های فرم",
    "فرم این گزارش",
    "به فرمی متصل نیست",
  ];
  if (reviewEditPassThrough.some((fragment) => message.includes(fragment))) {
    return message;
  }
  if (message.includes("اجازه") || message.includes("داشبورد")) return "شما به این بخش دسترسی ندارید.";
  if (message.includes("یافت نشد")) return "گزارش یافت نشد یا دسترسی ندارید.";
  if (message.includes("همگام")) return "گزارش باید ابتدا با موفقیت همگام‌سازی شود.";
  if (message.includes("دلیل")) return "برای برگشت گزارش، ثبت دلیل الزامی است.";
  if (message.includes("تغییر وضعیت")) return "وضعیت گزارش تغییر کرده است. اطلاعات را تازه‌سازی کنید.";
  // Lesan's `deleteOne` refuses to run while other schemas still reference the
  // document and returns the raw dependency dump in English. Surfacing that dump
  // tells the user nothing, and the generic fallback below hides the one fact
  // that matters: nothing was deleted because dependent records still exist.
  if (message.includes("please clear below relations status")) {
    return "این مورد اسناد وابسته دارد و حذف نشد. ابتدا اسناد وابسته را حذف یا منتقل کنید، یا گزینهٔ «حذف اسناد وابسته» را فعال کنید.";
  }
  if (message.includes("can not find this document")) return "این مورد یافت نشد؛ احتمالاً پیش‌تر حذف شده است.";
  return "خطایی رخ داد. لطفاً دوباره تلاش کنید.";
}
