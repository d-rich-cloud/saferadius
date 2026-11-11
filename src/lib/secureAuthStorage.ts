import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Supabase auth storage backed by the OS keystore.
 * Values are split so a session stays under the historical iOS size limit.
 * Nothing is written to AsyncStorage, and values are never logged.
 */
const CHUNK_SIZE = 1800;
const MAX_CHUNKS = 32;

const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

function supported(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

function storageKey(key: string): string {
  return `saferadius.auth.${key.replace(/[^A-Za-z0-9._-]/g, '_')}`;
}

async function readChunkCount(base: string): Promise<number | null> {
  const raw = await SecureStore.getItemAsync(`${base}.count`, options);
  if (!raw) return null;
  const count = Number(raw);
  if (!Number.isInteger(count) || count < 1 || count > MAX_CHUNKS) return null;
  return count;
}

async function removeChunks(base: string): Promise<void> {
  let count: number | null = null;
  try {
    count = await readChunkCount(base);
  } catch {
    count = null;
  }
  const indexes = count ?? 0;
  const deletions = [SecureStore.deleteItemAsync(`${base}.count`, options)];
  for (let index = 0; index < indexes; index += 1) {
    deletions.push(SecureStore.deleteItemAsync(`${base}.${index}`, options));
  }
  await Promise.all(deletions.map((deletion) => deletion.catch(() => undefined)));
}

export const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (!supported()) return null;
    const base = storageKey(key);
    try {
      const count = await readChunkCount(base);
      if (!count) return null;
      let value = '';
      for (let index = 0; index < count; index += 1) {
        const part = await SecureStore.getItemAsync(`${base}.${index}`, options);
        if (part == null) {
          await removeChunks(base);
          return null;
        }
        value += part;
      }
      return value;
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    if (!supported()) return;
    const base = storageKey(key);
    try {
      await removeChunks(base);
      const count = Math.max(1, Math.ceil(value.length / CHUNK_SIZE));
      if (count > MAX_CHUNKS) {
        throw new Error('Could not store the auth session.');
      }
      for (let index = 0; index < count; index += 1) {
        await SecureStore.setItemAsync(
          `${base}.${index}`,
          value.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
          options,
        );
      }
      await SecureStore.setItemAsync(`${base}.count`, String(count), options);
    } catch (error) {
      await removeChunks(base).catch(() => undefined);
      if (error instanceof Error && error.message === 'Could not store the auth session.') {
        throw error;
      }
      throw new Error('Could not store the auth session.');
    }
  },

  async removeItem(key: string): Promise<void> {
    if (!supported()) return;
    try {
      await removeChunks(storageKey(key));
    } catch {
      // A failed delete leaves the next read to treat the entry as unavailable.
    }
  },
};
