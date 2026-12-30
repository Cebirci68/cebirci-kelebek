// Cebirci Kelebek uygulama kaydı.
// Yedekleme sistemi uygulamanın localStorage ve IndexedDB verilerini otomatik kapsar.
window.CEBIRCI_APPS = [
  {
    id: 'kelebek',
    name: 'Cebirci Kelebek',
    shortName: 'Cebirci Kelebek',
    description: 'Ortak sınav salon ve kelebek dağıtımı',
    file: 'apps/kelebek.html',
    accent: '#2563eb',
    accentSoft: 'rgba(59, 130, 246, 0.25)',
    dbNames: ['CebirciKelebekDB'],
    storageKeys: ['kelebekDB_v6_27'],
    iconSvg:
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="100" height="100" rx="22" fill="#FBFBFB"/><path d="M72 35 A28 28 0 1 0 72 65" fill="none" stroke="#2C3E50" stroke-width="24" stroke-linecap="butt"/><g transform="translate(8, 12)"><path d="M4 4 L16 16" stroke="#007bc7" stroke-width="12" stroke-linecap="round"/><path d="M4 28 L16 16" stroke="#3498DB" stroke-width="12" stroke-linecap="round"/><path d="M28 4 L16 16" stroke="#007bc7" stroke-width="12" stroke-linecap="round"/><path d="M28 28 L16 16" stroke="#3498DB" stroke-width="12" stroke-linecap="round"/><rect x="14.5" y="10" width="3" height="12" rx="1.5" fill="#2C3E50"/><path d="M14.5 10 Q 11 6, 7 7" stroke="#2C3E50" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M17.5 10 Q 21 6, 25 7" stroke="#2C3E50" stroke-width="1.5" fill="none" stroke-linecap="round"/></g></svg>'
  }
];
