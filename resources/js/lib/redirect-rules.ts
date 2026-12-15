/** Strict site-relative paths; reject browser-normalized off-site spellings. */
export function safeRedirectPath(path: unknown): path is string {
  return typeof path === "string" && path.length > 0 && path.length <= 300 &&
    path.startsWith("/") && !path.startsWith("//") &&
    !/[\s\\\u0000-\u001f\u007f]/.test(path) &&
    !/%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f|25)/i.test(path);
}