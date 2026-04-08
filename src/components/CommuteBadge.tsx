import React from 'react';

interface CommuteBadgeProps {
  commuteFrom: string;
  commuteMinutes: number;
  state?: string;
}

export default function CommuteBadge({
  commuteFrom,
  commuteMinutes,
  state,
}: CommuteBadgeProps) {
  const location = state ? `${commuteFrom}, ${state}` : commuteFrom;

  return (
    <span className="text-sm text-gray-500">
      📍 {location} · ~{commuteMinutes} min drive
    </span>
  );
}
