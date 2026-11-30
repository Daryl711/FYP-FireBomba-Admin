import { Alert, Platform } from 'react-native';

// react-native-web ships Alert.alert as an empty function, so in the browser
// every confirm dialog (delete, log out) and error message silently did
// nothing. Map it to the browser's own dialogs:
// - zero or one button: window.alert, then run that button
// - otherwise: window.confirm; OK runs the first non-cancel button,
//   Cancel runs the button with style "cancel".
// Imported once from App.js. No effect on iOS/Android.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
	Alert.alert = (title, message, buttons) => {
		const text = [title, message].filter(Boolean).join('\n\n');
		const list = buttons ?? [];

		if (list.length <= 1) {
			window.alert(text);
			list[0]?.onPress?.();
			return;
		}

		const cancel = list.find((b) => b.style === 'cancel');
		const confirm = list.find((b) => b !== cancel);
		if (window.confirm(text)) confirm?.onPress?.();
		else cancel?.onPress?.();
	};
}
