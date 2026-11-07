export function scrollToCertificate(): void {
  document.getElementById('membership-certificate')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
