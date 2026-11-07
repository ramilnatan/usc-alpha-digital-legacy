export function scrollToEvents(): void {
  document.getElementById('events')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
