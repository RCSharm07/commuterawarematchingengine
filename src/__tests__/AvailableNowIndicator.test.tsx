/**
 * Component tests for AvailableNowIndicator
 * TDD: Written FIRST — these should fail until implementation exists
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import AvailableNowIndicator from '@/components/AvailableNowIndicator';

describe('AvailableNowIndicator', () => {
  it('renders "Available now" text when isAvailable is true', () => {
    render(<AvailableNowIndicator isAvailable={true} />);
    expect(screen.getByText(/available now/i)).toBeInTheDocument();
  });

  it('renders nothing when isAvailable is false', () => {
    const { container } = render(<AvailableNowIndicator isAvailable={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a green indicator element when available', () => {
    render(<AvailableNowIndicator isAvailable={true} />);
    const dot = document.querySelector('.bg-green-500');
    expect(dot).toBeInTheDocument();
  });

  it('does not render green dot when not available', () => {
    render(<AvailableNowIndicator isAvailable={false} />);
    const dot = document.querySelector('.bg-green-500');
    expect(dot).not.toBeInTheDocument();
  });
});
