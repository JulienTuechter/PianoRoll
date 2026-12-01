import { useSyncExternalStore } from 'react';
import type { LocalText } from '../../../core/theory/music';
import { getLocale, subscribeLocale } from '../../../i18n';

/** Text einer Lektion in der aktuellen Sprache. */
export function useText(): (t: LocalText) => string {
  const locale = useSyncExternalStore(subscribeLocale, getLocale);
  return (t) => t[locale];
}
