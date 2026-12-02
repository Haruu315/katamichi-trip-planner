import { useEffect, useRef, useState } from 'react';
import type { Place } from '../../core/models.js';

type Props = {
  id: string;
  name?: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  compact?: boolean;
  trailing?: React.ReactNode;
};

export function PlaceInput({ id, name, value, placeholder, onChange, compact = false, trailing }: Props) {
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focused) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(value)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { places: Place[] };
          setSuggestions(data.places);
          setActiveIndex(-1);
        }
      } catch {
        // ignore abort
      }
    }, 110);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, focused]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const pick = (place: Place) => {
    onChange(place.name);
    setFocused(false);
    setActiveIndex(-1);
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative', minWidth: 0 }}>
      <div className="input-row">
        <input
          id={id}
          name={name}
          type="search"
          role="combobox"
          aria-expanded={focused && suggestions.length > 0}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          className="input"
          style={compact ? { minHeight: 38, padding: '4px 10px' } : undefined}
          placeholder={placeholder}
          value={value}
          autoComplete="off"
          enterKeyHint="search"
          onFocus={() => setFocused(true)}
          onChange={e => onChange(e.target.value)}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') {
              setFocused(false);
              return;
            }
            if (!focused || suggestions.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex(prev => (prev + 1) % suggestions.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex(prev => (prev <= 0 ? suggestions.length - 1 : prev - 1));
            } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
              e.preventDefault();
              pick(suggestions[activeIndex]!);
            }
          }}
        />
        {trailing}
      </div>

      {focused && suggestions.length > 0 && (
        <ul id={`${id}-listbox`} className="autocomplete-list" role="listbox" aria-label="候補一覧">
          {suggestions.map((p, idx) => (
            <li key={p.id} role="option" aria-selected={idx === activeIndex}>
              <button
                type="button"
                className="autocomplete-item"
                style={idx === activeIndex ? { background: 'var(--accent-soft)' } : undefined}
                onClick={() => pick(p)}
              >
                <span>{p.name}</span>
                <span className="autocomplete-item__sub">{p.subtitle}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
