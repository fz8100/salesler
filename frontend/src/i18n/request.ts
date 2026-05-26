import { getRequestConfig } from 'next-intl/server';

export default getRequestConfig(async () => {
  // v1: English only. Add locale detection here when adding more languages.
  return {
    locale: 'en',
    messages: (await import('../../messages/en.json')).default,
  };
});
