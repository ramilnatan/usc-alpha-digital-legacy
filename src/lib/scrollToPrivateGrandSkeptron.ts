export function scrollToPrivateGrandSkeptron(): void {
  const target = document.getElementById('private-grand-skeptron');
  if (!target) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}
