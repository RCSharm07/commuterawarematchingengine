'use client';

import React from 'react';

interface AvailabilityToggleProps {
  isAvailableNow: boolean;
  onChange: (value: boolean) => void;
}

export default function AvailabilityToggle({
  isAvailableNow,
  onChange,
}: AvailabilityToggleProps) {
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    onChange(e.target.checked);
  }

  return (
    <label className="flex cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        checked={isAvailableNow}
        onChange={handleChange}
        className="h-5 w-5 cursor-pointer accent-green-500"
      />
      <span className="text-sm font-medium">
        I&apos;m available for tasks right now
      </span>
    </label>
  );
}
