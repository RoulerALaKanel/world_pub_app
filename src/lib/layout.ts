// On the web the app is shown as a centered column: screens are designed for a
// phone and stretch badly on a wide monitor. Native layouts are not affected.
import { Platform, useWindowDimensions } from 'react-native';

export const APP_MAX_WIDTH = 600;

/** Width available to a screen. Use it instead of the window width. */
export function useAppWidth(): number {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' ? Math.min(width, APP_MAX_WIDTH) : width;
}

// react-native-web renders modals outside of the app tree: keep them in the column
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `[aria-modal="true"] { left: 0 !important; right: 0 !important; margin: 0 auto; max-width: ${APP_MAX_WIDTH}px; }`;
  document.head.appendChild(style);
}
