export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const narrow = window.innerWidth <= 760;
  const landscapePhone = window.innerWidth <= 940 && window.innerHeight <= 520;
  return coarse || narrow || landscapePhone;
}
