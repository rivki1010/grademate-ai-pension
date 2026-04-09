type DesktopScannerAPI = {
  getScannerStatus?: () => Promise<string>;
  scanAllPages?: () => Promise<Array<{ name?: string; mimeType?: string; base64: string }>>;
};

declare global {
  interface Window {
    electronAPI?: DesktopScannerAPI;
    tauriScannerAPI?: DesktopScannerAPI;
  }
}

const getDesktopScannerAPI = (): DesktopScannerAPI | null => {
  if (typeof window === 'undefined') return null;
  return window.electronAPI || window.tauriScannerAPI || null;
};

const base64ToFile = (base64: string, filename: string, mimeType: string): File => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename, { type: mimeType });
};

const browserFallbackPicker = async (): Promise<File[]> => {
  return new Promise((resolve) => {
    setTimeout(() => {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        if (e.target.files && e.target.files.length > 0) {
          resolve(Array.from(e.target.files));
        } else {
          resolve([]);
        }
      };
      input.click();
    }, 100);
  });
};

export const scanDocument = async (): Promise<File[]> => {
  const desktopAPI = getDesktopScannerAPI();
  if (desktopAPI?.scanAllPages) {
    const scanned = await desktopAPI.scanAllPages();
    return scanned.map((item, index) =>
      base64ToFile(
        item.base64,
        item.name || `scan_${index + 1}.jpg`,
        item.mimeType || 'image/jpeg'
      )
    );
  }
  return browserFallbackPicker();
};

export const getScannerStatus = async (): Promise<string> => {
  const desktopAPI = getDesktopScannerAPI();
  if (desktopAPI?.getScannerStatus) {
    return desktopAPI.getScannerStatus();
  }
  return 'מצב דפדפן (בחירת קבצים ידנית)';
};
