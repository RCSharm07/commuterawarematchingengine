'use client';

import React from 'react';
import { COMMUTE_OPTIONS, TRANSPORT_MODES } from '@/lib/came/types';
import type { CommuteMinutes, TransportMode } from '@/lib/came/types';

interface CommutePreferencesFormProps {
  maxCommuteMinutes: CommuteMinutes;
  transportMode: TransportMode | null;
  onCommuteChange: (value: CommuteMinutes) => void;
  onTransportChange: (value: TransportMode | null) => void;
}

export default function CommutePreferencesForm({
  maxCommuteMinutes,
  transportMode,
  onCommuteChange,
  onTransportChange,
}: CommutePreferencesFormProps) {
  function handleCommuteChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const raw = e.target.value;
    onCommuteChange(raw === '' ? null : (Number(raw) as CommuteMinutes));
  }

  function handleTransportChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const raw = e.target.value;
    onTransportChange(raw === '' ? null : (raw as TransportMode));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="commute-distance" className="text-sm font-medium">
          How far will you travel for a gig?
        </label>
        <select
          id="commute-distance"
          value={maxCommuteMinutes ?? ''}
          onChange={handleCommuteChange}
          className="rounded border border-gray-300 px-3 py-2 text-sm"
        >
          {COMMUTE_OPTIONS.map((opt) => (
            <option key={String(opt.value)} value={opt.value ?? ''}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="transport-mode" className="text-sm font-medium">
          How do you get around?
        </label>
        <select
          id="transport-mode"
          value={transportMode ?? ''}
          onChange={handleTransportChange}
          className="rounded border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">Select a mode</option>
          {TRANSPORT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
