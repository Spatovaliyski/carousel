export const cx = (...names: (string | undefined)[]): string => names.filter(Boolean).join(' ');
