export function scrollToDigitalYearbook(): void {
  document.getElementById('digital-yearbook')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
