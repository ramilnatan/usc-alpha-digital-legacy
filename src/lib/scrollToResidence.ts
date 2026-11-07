export function scrollToResidence(): void {
  document.getElementById('usc-alpha-residence')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
