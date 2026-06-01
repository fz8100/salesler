const KEYS = {
  apiKey: 'salesler_api_key',
  apiUrl: 'salesler_api_url',
} as const;

const DEFAULT_API_URL = 'https://api.salesler.io';

export async function getApiKey(): Promise<string | null> {
  const result = await chrome.storage.local.get(KEYS.apiKey);
  return (result[KEYS.apiKey] as string) ?? null;
}

export async function setApiKey(key: string): Promise<void> {
  await chrome.storage.local.set({ [KEYS.apiKey]: key });
}

export async function getApiUrl(): Promise<string> {
  const result = await chrome.storage.local.get(KEYS.apiUrl);
  return (result[KEYS.apiUrl] as string) || DEFAULT_API_URL;
}

export async function setApiUrl(url: string): Promise<void> {
  await chrome.storage.local.set({ [KEYS.apiUrl]: url });
}

export async function clear(): Promise<void> {
  await chrome.storage.local.remove([KEYS.apiKey, KEYS.apiUrl]);
}
