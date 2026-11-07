import { ActionSheetIOS, Linking, Platform } from 'react-native';

export async function openDirections(lat: number, lng: number, label?: string): Promise<void> {
  const encodedLabel = encodeURIComponent(label ?? 'Destination');
  const apple = `http://maps.apple.com/?daddr=${lat},${lng}&q=${encodedLabel}`;
  const google = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  if (Platform.OS === 'ios') {
    const canApple = await Linking.canOpenURL(apple);
    const canGoogle = await Linking.canOpenURL('comgooglemaps://');
    if (canApple && canGoogle) {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Apple Maps', 'Google Maps'],
          cancelButtonIndex: 0,
        },
        (index) => {
          if (index === 1) void Linking.openURL(apple);
          if (index === 2) void Linking.openURL(google);
        },
      );
      return;
    }
    await Linking.openURL(canApple ? apple : google);
    return;
  }

  // Android — prefer Google Maps
  await Linking.openURL(google);
}

export async function openDialer(phone: string): Promise<void> {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!cleaned) return;
  await Linking.openURL(`tel:${cleaned}`);
}
