'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';

interface SkillGroup {
  original: string;
  suggestions: string[];
  source: 'llm' | 'cache' | 'static';
}

interface SkillSuggestionChipsProps {
  suggestions: SkillGroup[];
  onAccept: (acceptedKeywords: string[]) => void;
  loading?: boolean;
}

export default function SkillSuggestionChips({
  suggestions,
  onAccept,
  loading = false,
}: SkillSuggestionChipsProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggleKeyword(keyword: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(keyword)) {
        next.delete(keyword);
      } else {
        next.add(keyword);
      }
      return next;
    });
  }

  function handleAcceptSelected() {
    onAccept([...selected]);
    setSelected(new Set());
  }

  function handleAcceptAll() {
    const all = suggestions.flatMap(g => g.suggestions);
    onAccept(all);
    setSelected(new Set());
  }

  if (suggestions.length === 0) {
    return null;
  }

  const totalSuggestions = suggestions.reduce((n, g) => n + g.suggestions.length, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">
          Suggested keywords to boost your visibility
        </p>
        {totalSuggestions > 0 && (
          <span className="text-xs text-muted-foreground">
            {selected.size} selected
          </span>
        )}
      </div>

      {suggestions.map((group) => (
        <div key={group.original} className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">
            Based on <span className="font-medium text-foreground">{group.original}</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {group.suggestions.map((keyword) => {
              const isSelected = selected.has(keyword);
              return (
                <button
                  key={keyword}
                  type="button"
                  onClick={() => toggleKeyword(keyword)}
                  className="cursor-pointer"
                  disabled={loading}
                >
                  <Badge variant={isSelected ? 'default' : 'outline'}>
                    {isSelected ? '✓ ' : '+ '}
                    {keyword}
                  </Badge>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className="flex gap-2 pt-2">
        <button
          type="button"
          onClick={handleAcceptSelected}
          disabled={selected.size === 0 || loading}
          className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
        >
          Add selected ({selected.size})
        </button>
        <button
          type="button"
          onClick={handleAcceptAll}
          disabled={totalSuggestions === 0 || loading}
          className="rounded border border-border px-3 py-1.5 text-xs font-medium text-foreground disabled:opacity-50"
        >
          Add all ({totalSuggestions})
        </button>
      </div>
    </div>
  );
}
