export interface FolioDesktopBridge {
  isDesktop: true;
  platform: string;
  printDocument: () => void;
}

declare global {
  interface Window {
    folioDesktop?: FolioDesktopBridge;
  }
}
