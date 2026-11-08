import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const INSTALL_KEY = 'saferadius.device.installId';
const SECRET_KEY = 'saferadius.device.secret';

const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export type DeviceCredential = { installId: string; secret: string };

export function deviceCredentialSupported(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export async function readDeviceCredential(): Promise<DeviceCredential | null> {
  if (!deviceCredentialSupported()) return null;
  const installId = await SecureStore.getItemAsync(INSTALL_KEY, options);
  const secret = await SecureStore.getItemAsync(SECRET_KEY, options);
  if (!installId || !secret) return null;
  return { installId, secret };
}

/** Creates the install id and secret in the OS keystore. Never uses AsyncStorage. */
export async function getOrCreateDeviceCredential(): Promise<DeviceCredential | null> {
  if (!deviceCredentialSupported()) return null;
  const existing = await readDeviceCredential();
  if (existing) return existing;
  const installId = Crypto.randomUUID();
  const bytes = await Crypto.getRandomBytesAsync(32);
  const secret = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(INSTALL_KEY, installId, options);
  await SecureStore.setItemAsync(SECRET_KEY, secret, options);
  return { installId, secret };
}

export async function clearDeviceCredential(): Promise<void> {
  if (!deviceCredentialSupported()) return;
  await SecureStore.deleteItemAsync(INSTALL_KEY, options);
  await SecureStore.deleteItemAsync(SECRET_KEY, options);
}
