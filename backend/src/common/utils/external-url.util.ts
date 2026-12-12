export function isSafeHttpUrl(raw: string): boolean {
  if (!/^https?:\/\//i.test(raw) || /[\u0000-\u0020\u007f\\]/.test(raw)) return false;
  try {
    const url = new URL(raw);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}
