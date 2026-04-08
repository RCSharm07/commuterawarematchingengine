/**
 * Component tests for HumanSearchResults
 * TDD: Written FIRST — these should fail until implementation exists
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import HumanSearchResults from '@/components/HumanSearchResults';
import { HumanSearchResponse, HumanSearchResult } from '@/lib/came/types';

const makeHuman = (id: string, name: string): HumanSearchResult => ({
  id,
  name,
  skills: ['JavaScript'],
  city: 'San Jose',
  state: 'CA',
  country: 'US',
  hourlyRate: 50,
  email: `${id}@example.com`,
  maxCommuteMinutes: null,
  transportMode: null,
  isAvailableNow: false,
  tasksCompleted: 0,
  lastLoginAt: null,
});

// 4+ results — not sparse
const localResponse: HumanSearchResponse = {
  results: [makeHuman('1', 'Alice'), makeHuman('2', 'Bob'), makeHuman('3', 'Carol'), makeHuman('4', 'Dave')],
  total: 4,
  expanded: false,
  searchedCity: 'San Jose',
};

// 2 results — sparse (< 3)
const sparseLocalResponse: HumanSearchResponse = {
  results: [makeHuman('1', 'Alice'), makeHuman('2', 'Bob')],
  total: 2,
  expanded: false,
  searchedCity: 'San Ramon',
};

// 0 results locally, not expanded yet
const emptyLocalResponse: HumanSearchResponse = {
  results: [],
  total: 0,
  expanded: false,
  searchedCity: 'San Ramon',
};

const expandedResponse: HumanSearchResponse = {
  results: [makeHuman('3', 'Carol')],
  total: 1,
  expanded: true,
  searchedCity: 'San Ramon',
};

const expandedEmptyResponse: HumanSearchResponse = {
  results: [],
  total: 0,
  expanded: true,
  searchedCity: 'San Ramon',
};

describe('HumanSearchResults', () => {
  // -------------------------------------------------------------------
  // Card rendering
  // -------------------------------------------------------------------

  it('renders a card for each result', () => {
    render(<HumanSearchResults response={localResponse} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('Carol')).toBeInTheDocument();
    expect(screen.getByText('Dave')).toBeInTheDocument();
  });

  // -------------------------------------------------------------------
  // Expanded banner
  // -------------------------------------------------------------------

  it('shows nearby cities banner when expanded is true and results exist', () => {
    render(<HumanSearchResults response={expandedResponse} />);
    expect(
      screen.getByText(/showing humans from nearby cities/i)
    ).toBeInTheDocument();
  });

  it('includes the searched city name in the expanded banner', () => {
    render(<HumanSearchResults response={expandedResponse} />);
    const banner = screen.getByText(/showing humans from nearby cities/i);
    expect(banner.textContent).toContain('San Ramon');
  });

  it('shows no banner when expanded is false', () => {
    render(<HumanSearchResults response={localResponse} />);
    expect(
      screen.queryByText(/showing humans from nearby cities/i)
    ).not.toBeInTheDocument();
  });

  // -------------------------------------------------------------------
  // Post a Bounty CTA (expanded + empty)
  // -------------------------------------------------------------------

  it('shows post bounty CTA when expanded is true and results are empty', () => {
    render(<HumanSearchResults response={expandedEmptyResponse} />);
    expect(screen.getByText(/no humans found nearby/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /post.*bounty/i })
    ).toBeInTheDocument();
  });

  it('calls onPostBounty when CTA button is clicked', () => {
    const onPostBounty = jest.fn();
    render(
      <HumanSearchResults
        response={expandedEmptyResponse}
        onPostBounty={onPostBounty}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /post.*bounty/i }));
    expect(onPostBounty).toHaveBeenCalledTimes(1);
  });

  it('does not show bounty CTA when results exist', () => {
    render(<HumanSearchResults response={expandedResponse} />);
    expect(
      screen.queryByRole('button', { name: /post.*bounty/i })
    ).not.toBeInTheDocument();
  });

  // -------------------------------------------------------------------
  // "Become Rentable" CTA — sparse or empty local areas
  // -------------------------------------------------------------------

  it('shows "Become Rentable" CTA when local results are sparse (< 3)', () => {
    render(<HumanSearchResults response={sparseLocalResponse} />);
    const cta = screen.getByRole('link', { name: /become rentable/i });
    expect(cta).toBeInTheDocument();
    expect(cta).toHaveAttribute('href', expect.stringContaining('rentahuman.ai'));
  });

  it('shows "Become Rentable" CTA with searched city name when sparse', () => {
    render(<HumanSearchResults response={sparseLocalResponse} />);
    expect(screen.getByText(/San Ramon needs more humans/i)).toBeInTheDocument();
  });

  it('shows "Become Rentable" CTA when local results are empty (0)', () => {
    render(<HumanSearchResults response={emptyLocalResponse} />);
    expect(
      screen.getByRole('link', { name: /become rentable/i })
    ).toBeInTheDocument();
  });

  it('shows "Become Rentable" CTA when expanded + empty', () => {
    render(<HumanSearchResults response={expandedEmptyResponse} />);
    expect(
      screen.getByRole('link', { name: /become rentable/i })
    ).toBeInTheDocument();
  });

  it('shows "Become Rentable" alongside expanded results when searched city is sparse', () => {
    render(<HumanSearchResults response={expandedResponse} />);
    // expanded=true means local was 0, so "become rentable" should still show
    expect(
      screen.getByRole('link', { name: /become rentable/i })
    ).toBeInTheDocument();
  });

  it('does NOT show "Become Rentable" when local results are 3+', () => {
    render(<HumanSearchResults response={localResponse} />);
    expect(
      screen.queryByRole('link', { name: /become rentable/i })
    ).not.toBeInTheDocument();
  });

  it('calls onBecomeRentable when provided and CTA is clicked', () => {
    const onBecomeRentable = jest.fn();
    render(
      <HumanSearchResults
        response={sparseLocalResponse}
        onBecomeRentable={onBecomeRentable}
      />
    );
    fireEvent.click(screen.getByRole('link', { name: /become rentable/i }));
    expect(onBecomeRentable).toHaveBeenCalledTimes(1);
  });
});
