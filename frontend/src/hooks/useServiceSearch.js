import { useMemo, useState } from 'react';
import { filterServiceCategories } from '../constants/servicesConfig';

/**
 * Lightweight local case-insensitive search over the centralized services config.
 * Never transmits queries over the network.
 */
export function useServiceSearch() {
  const [query, setQuery] = useState('');

  const results = useMemo(() => filterServiceCategories(query), [query]);
  const hasQuery = query.trim().length > 0;

  const clear = () => setQuery('');

  return {
    query,
    setQuery,
    clear,
    hasQuery,
    results,
  };
}
