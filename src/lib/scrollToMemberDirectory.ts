export function scrollToMemberDirectory(): void {
  document.getElementById('member-directory')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
