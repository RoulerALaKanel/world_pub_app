// react-native-web ships Alert.alert as a no-op: on the web every
// confirmation dialog of the app (checkout, packs, boosts…) silently did
// nothing. This maps Alert.alert onto the browser's own dialogs.
// Imported once, first thing, in app/_layout.tsx.
import { Alert, Platform, type AlertButton } from 'react-native';

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const list = buttons ?? [];

    if (list.length <= 1) {
      window.alert(text);
      list[0]?.onPress?.();
      return;
    }

    // Two or more buttons: OK runs the last non-cancel button, Cancel the cancel one
    const cancel = list.find((b) => b.style === 'cancel');
    const confirm = [...list].reverse().find((b) => b !== cancel) ?? list[list.length - 1];
    const label = confirm.text ? `\n\n[OK] ${confirm.text}` : '';
    if (window.confirm(text + label)) confirm.onPress?.();
    else cancel?.onPress?.();
  };
}

export {};
