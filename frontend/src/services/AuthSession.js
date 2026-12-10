import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY = 'ambatufit_access_token';
let memoryToken = null;
const listeners = new Set();

function isWeb() {
  return Platform?.OS === 'web';
}

export const AuthSession = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  async restore() {
    try {
      if (isWeb()) {
        memoryToken = globalThis?.localStorage?.getItem?.(KEY) || null;
        return memoryToken;
      }
      memoryToken = await SecureStore.getItemAsync(KEY);
      return memoryToken;
    } catch {
      memoryToken = null;
      return null;
    }
  },
  async set(token) {
    memoryToken = token;
    if (isWeb()) {
      try {
        globalThis?.localStorage?.setItem?.(KEY, token);
      } catch {}
      return;
    }
    await SecureStore.setItemAsync(KEY, token);
  },
  async clear() {
    memoryToken = null;
    try {
      if (isWeb()) {
        globalThis?.localStorage?.removeItem?.(KEY);
      } else {
        await SecureStore.deleteItemAsync(KEY);
      }
    } catch {}
    listeners.forEach((listener) => listener());
  },
  getToken() {
    return memoryToken;
  },
};
