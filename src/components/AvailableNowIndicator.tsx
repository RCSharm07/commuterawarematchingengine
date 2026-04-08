import React from 'react';

interface AvailableNowIndicatorProps {
  isAvailable: boolean;
}

export default function AvailableNowIndicator({
  isAvailable,
}: AvailableNowIndicatorProps) {
  if (!isAvailable) {
    return null;
  }

  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-2 w-2 rounded-full bg-green-500 animate-pulse" />
      <span className="text-sm font-medium text-green-700">Available now</span>
    </span>
  );
}
