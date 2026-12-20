import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { searchEntries, type SearchEntry } from '../lib/search';

/**
 * Search Island (T8, #34): the one interactive piece restored from
 * the pre-Astro site. The index is built at build time and passed as
 * a prop (`src/lib/search.ts`); this component fetches nothing and
 * imports no loaders, router, or i18n runtime.
 */
export default function SearchBar({
  index,
  placeholder = 'Search services...',
  noResultsLabel = 'No results found',
  label = 'Search services',
  size = 'md',
}: {
  index: SearchEntry[];
  placeholder?: string;
  noResultsLabel?: string;
  label?: string;
  size?: 'md' | 'lg';
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const results = useMemo(() => searchEntries(index, query), [index, query]);

  // The box can be in use before this Island loads, and React does not
  // see those events. Pick up the focus and the text from the page.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    if (input.value) setQuery(input.value);
    if (document.activeElement === input) setFocused(true);
  }, []);

  const showResults = focused && query.trim().length > 0;

  return (
    <div className="relative w-full text-left">
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-600"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        value={query}
        onChange={event => setQuery(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        aria-expanded={showResults}
        aria-controls={`${inputId}-results`}
        className={`w-full rounded-full border-0 bg-white py-3 pl-11 pr-5 text-gray-700 shadow-sm focus:outline-none focus:ring-2 ${size === 'lg' ? 'h-14 text-base focus:ring-4 focus:ring-primary-300' : 'h-11 text-sm focus:ring-primary-600'}`}
      />
      {showResults && (
        <div
          id={`${inputId}-results`}
          role="listbox"
          aria-label="Search results"
          className="absolute left-0 right-0 top-full z-20 mt-2 max-h-96 overflow-y-auto rounded-lg border border-gray-300 bg-white text-left shadow-lg"
          // Keep the input focused/blur state from hiding results
          // before a click navigates.
          onMouseDown={event => event.preventDefault()}
        >
          {results.length > 0 ? (
            results.map(result => (
              <a
                key={result.href}
                href={result.href}
                role="option"
                aria-selected={false}
                className="block border-b border-gray-100 px-4 py-2 last:border-b-0 hover:bg-primary-50"
              >
                <span className="block text-sm font-medium leading-5 text-gray-900">
                  {result.title}{' '}
                  <span className="whitespace-nowrap rounded-full bg-blue-100 px-2 py-0.5 align-middle text-xs font-medium text-blue-700">
                    {result.typeLabel}
                  </span>
                </span>
                {result.description && (
                  <span className="block truncate text-xs leading-4 text-gray-600">
                    {result.description}
                  </span>
                )}
              </a>
            ))
          ) : (
            <p className="p-4 text-center text-sm text-gray-500">
              {noResultsLabel}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
