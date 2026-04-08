import React from 'react';
import { HumanSearchResponse } from '@/lib/came/types';
import HumanProfileCard from '@/components/HumanProfileCard';

/** Threshold: show "Become Rentable" CTA when local results are below this */
const SPARSE_THRESHOLD = 3;

interface HumanSearchResultsProps {
  response: HumanSearchResponse;
  onPostBounty?: () => void;
  onBecomeRentable?: () => void;
}

function isSparseArea(response: HumanSearchResponse): boolean {
  // If search expanded, the original city had 0 local results — always sparse
  if (response.expanded) return true;
  return response.results.length < SPARSE_THRESHOLD;
}

function BecomeRentableCta({
  city,
  onBecomeRentable,
}: {
  city: string;
  onBecomeRentable?: () => void;
}) {
  return (
    <div className="rounded-lg border border-dashed border-green-300 bg-green-50 p-4 text-center">
      <p className="text-sm text-green-800">
        {city} needs more humans! Have skills to offer?
      </p>
      <a
        href="https://rentahuman.ai/become-rentable"
        onClick={onBecomeRentable}
        className="mt-2 inline-block rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 transition-colors"
      >
        Become Rentable
      </a>
    </div>
  );
}

export default function HumanSearchResults({
  response,
  onPostBounty,
  onBecomeRentable,
}: HumanSearchResultsProps) {
  const { results, expanded, searchedCity } = response;
  const sparse = isSparseArea(response);

  // Expanded search, zero results: show both CTAs
  if (expanded && results.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-lg border border-gray-200 p-6 text-center">
          <p className="text-gray-600">
            No humans found nearby. Post this as a bounty instead!
          </p>
          <button
            onClick={onPostBounty}
            className="mt-3 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            Post a Bounty
          </button>
        </div>
        <BecomeRentableCta city={searchedCity} onBecomeRentable={onBecomeRentable} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {expanded && results.length > 0 && (
        <p className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Showing humans from nearby cities who can commute to {searchedCity}
        </p>
      )}
      <div className="flex flex-col gap-3">
        {results.map((human) => (
          <HumanProfileCard key={human.id} human={human} />
        ))}
      </div>
      {sparse && (
        <BecomeRentableCta city={searchedCity} onBecomeRentable={onBecomeRentable} />
      )}
    </div>
  );
}
