import type { ClipverseAPI } from '../preload/index';

declare global {
  interface Window {
    clipverse: ClipverseAPI;
  }
}

export {};
