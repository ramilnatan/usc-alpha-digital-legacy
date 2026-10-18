export function scrollToAdminDashboard(): void {
  document.getElementById('admin-dashboard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
