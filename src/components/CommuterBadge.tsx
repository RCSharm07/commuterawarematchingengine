import React from 'react';
import type { CommuterVerification } from '@/lib/came/commuterVerification';

interface CommuterBadgeProps {
  verification: CommuterVerification;
}

const tierStyles: Record<string, string> = {
  verified: 'bg-green-100 text-green-800 border-green-300',
  established: 'bg-blue-100 text-blue-800 border-blue-300',
  new: 'bg-gray-100 text-gray-600 border-gray-300',
};

const confidenceStyles: Record<string, { color: string; label: string }> = {
  high: { color: 'text-green-600', label: 'Likely to commute' },
  medium: { color: 'text-yellow-600', label: 'May commute' },
  low: { color: 'text-orange-600', label: 'Near commute limit' },
};

export default function CommuterBadge({ verification }: CommuterBadgeProps) {
  const { tier, label, badges, commuteConfidence, score } = verification;
  const style = tierStyles[tier] ?? tierStyles.new;
  const confidence = confidenceStyles[commuteConfidence] ?? confidenceStyles.low;

  return (
    <div className="mt-2 space-y-1.5">
      {/* Tier badge */}
      <div className="flex items-center gap-2">
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}>
          {tier === 'verified' && (
            <svg className="mr-1 h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
            </svg>
          )}
          {label}
        </span>
        <span className={`text-xs ${confidence.color}`}>
          {confidence.label}
        </span>
      </div>

      {/* Trust badges */}
      {badges.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {badges.map((badge) => (
            <span
              key={badge}
              className="rounded bg-gray-50 px-1.5 py-0.5 text-[10px] text-gray-500 border border-gray-200"
            >
              {badge}
            </span>
          ))}
        </div>
      )}

      {/* Score bar */}
      <div className="flex items-center gap-2">
        <div className="h-1 flex-1 rounded-full bg-gray-200 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              score >= 50 ? 'bg-green-500' :
              score >= 25 ? 'bg-blue-500' :
              'bg-gray-400'
            }`}
            style={{ width: `${score}%` }}
          />
        </div>
        <span className="text-[10px] text-gray-400">{score}/100</span>
      </div>
    </div>
  );
}
