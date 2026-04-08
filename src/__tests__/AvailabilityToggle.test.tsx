/**
 * Component tests for AvailabilityToggle
 * TDD: Written FIRST — these should fail until implementation exists
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import AvailabilityToggle from '@/components/AvailabilityToggle';

describe('AvailabilityToggle', () => {
  it('renders the "available now" label text', () => {
    render(<AvailabilityToggle isAvailableNow={false} onChange={() => {}} />);
    expect(
      screen.getByText(/available for tasks right now/i)
    ).toBeInTheDocument();
  });

  it('renders a checkbox/toggle input', () => {
    render(<AvailabilityToggle isAvailableNow={false} onChange={() => {}} />);
    const input = screen.getByRole('checkbox');
    expect(input).toBeInTheDocument();
  });

  it('is unchecked when isAvailableNow is false', () => {
    render(<AvailabilityToggle isAvailableNow={false} onChange={() => {}} />);
    const input = screen.getByRole('checkbox') as HTMLInputElement;
    expect(input.checked).toBe(false);
  });

  it('is checked when isAvailableNow is true', () => {
    render(<AvailabilityToggle isAvailableNow={true} onChange={() => {}} />);
    const input = screen.getByRole('checkbox') as HTMLInputElement;
    expect(input.checked).toBe(true);
  });

  it('calls onChange with true when toggled on', () => {
    const onChange = jest.fn();
    render(<AvailabilityToggle isAvailableNow={false} onChange={onChange} />);

    const input = screen.getByRole('checkbox');
    fireEvent.click(input);

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('calls onChange with false when toggled off', () => {
    const onChange = jest.fn();
    render(<AvailabilityToggle isAvailableNow={true} onChange={onChange} />);

    const input = screen.getByRole('checkbox');
    fireEvent.click(input);

    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('calls onChange exactly once per click', () => {
    const onChange = jest.fn();
    render(<AvailabilityToggle isAvailableNow={false} onChange={onChange} />);

    fireEvent.click(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
