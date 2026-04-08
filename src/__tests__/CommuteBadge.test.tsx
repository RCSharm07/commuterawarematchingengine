/**
 * Component tests for CommuteBadge
 * TDD: Written FIRST — these should fail until implementation exists
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import CommuteBadge from '@/components/CommuteBadge';

describe('CommuteBadge', () => {
  it('renders commute city in the badge text', () => {
    render(
      <CommuteBadge commuteFrom="Fremont" commuteMinutes={20} state="CA" />
    );
    expect(screen.getByText(/Fremont/)).toBeInTheDocument();
  });

  it('includes state when provided', () => {
    render(
      <CommuteBadge commuteFrom="Fremont" commuteMinutes={20} state="CA" />
    );
    expect(screen.getByText(/CA/)).toBeInTheDocument();
  });

  it('shows approximate drive time with tilde prefix', () => {
    render(
      <CommuteBadge commuteFrom="Fremont" commuteMinutes={20} state="CA" />
    );
    expect(screen.getByText(/~20 min/)).toBeInTheDocument();
  });

  it('renders the full formatted string correctly', () => {
    render(
      <CommuteBadge commuteFrom="Fremont" commuteMinutes={45} state="CA" />
    );
    expect(
      screen.getByText(/Fremont, CA\s*·\s*~45 min/)
    ).toBeInTheDocument();
  });

  it('renders without state when state is omitted', () => {
    render(<CommuteBadge commuteFrom="Oakland" commuteMinutes={30} />);
    expect(screen.getByText(/Oakland/)).toBeInTheDocument();
    expect(screen.getByText(/~30 min/)).toBeInTheDocument();
  });

  it('shows drive label', () => {
    render(
      <CommuteBadge commuteFrom="Fremont" commuteMinutes={20} state="CA" />
    );
    expect(screen.getByText(/drive/i)).toBeInTheDocument();
  });
});
