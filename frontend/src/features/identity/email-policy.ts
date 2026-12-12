const domains = new Set(['hust.edu.vn', 'sis.hust.edu.vn']);
export function isHustEmail(value: string) {
  const [name, domain, extra] = value.trim().toLowerCase().split('@');
  return Boolean(name && !/\s/.test(name) && !extra && domain && domains.has(domain) &&
    value.trim().split('@').length === 2);
}

export function isValidEmail(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}
