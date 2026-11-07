export function scrollToGallery(): void {
  document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
