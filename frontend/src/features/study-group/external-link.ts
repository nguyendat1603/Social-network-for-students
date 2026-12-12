export function isGroupExternalLink(value: string | null | undefined): boolean {
  const url = value?.trim();
  if (!url || !/^https?:\/\//i.test(url) || /[\u0000-\u0020\u007f\\]/.test(url)) return false;
  try {
    const parsed = new URL(url);
    return Boolean(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}
