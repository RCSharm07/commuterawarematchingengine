/**
 * Component tests for CommutePreferencesForm
 * TDD: Written FIRST — these should fail until implementation exists
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import CommutePreferencesForm from '@/components/CommutePreferencesForm';
import { COMMUTE_OPTIONS, TRANSPORT_MODES } from '@/lib/came/types';
import type { CommuteMinutes, TransportMode } from '@/lib/came/types';

const noop = () => {};

describe('CommutePreferencesForm', () => {
  const defaultProps = {
    maxCommuteMinutes: null as CommuteMinutes,
    transportMode: null as TransportMode | null,
    onCommuteChange: noop,
    onTransportChange: noop,
  };

  it('renders the commute distance label', () => {
    render(<CommutePreferencesForm {...defaultProps} />);
    expect(screen.getByText(/how far will you travel/i)).toBeInTheDocument();
  });

  it('renders the transport mode label', () => {
    render(<CommutePreferencesForm {...defaultProps} />);
    expect(screen.getByText(/how do you get around/i)).toBeInTheDocument();
  });

  it('renders all commute options in the commute dropdown', () => {
    render(<CommutePreferencesForm {...defaultProps} />);
    for (const opt of COMMUTE_OPTIONS) {
      expect(screen.getByRole('option', { name: opt.label })).toBeInTheDocument();
    }
  });

  it('renders all transport modes in the transport dropdown', () => {
    render(<CommutePreferencesForm {...defaultProps} />);
    // Each mode should appear as an option (plus the empty/null option)
    for (const mode of TRANSPORT_MODES) {
      expect(
        screen.getByRole('option', { name: new RegExp(mode, 'i') })
      ).toBeInTheDocument();
    }
  });

  it('calls onCommuteChange with numeric value when an option is selected', () => {
    const onCommuteChange = jest.fn();
    render(
      <CommutePreferencesForm {...defaultProps} onCommuteChange={onCommuteChange} />
    );

    const commuteSelect = screen.getByLabelText(/how far will you travel/i);
    fireEvent.change(commuteSelect, { target: { value: '60' } });

    expect(onCommuteChange).toHaveBeenCalledWith(60);
  });

  it('calls onCommuteChange with null when "Just my city" is selected', () => {
    const onCommuteChange = jest.fn();
    render(
      <CommutePreferencesForm {...defaultProps} onCommuteChange={onCommuteChange} />
    );

    const commuteSelect = screen.getByLabelText(/how far will you travel/i);
    fireEvent.change(commuteSelect, { target: { value: '' } });

    expect(onCommuteChange).toHaveBeenCalledWith(null);
  });

  it('calls onTransportChange with the selected mode string', () => {
    const onTransportChange = jest.fn();
    render(
      <CommutePreferencesForm {...defaultProps} onTransportChange={onTransportChange} />
    );

    const transportSelect = screen.getByLabelText(/how do you get around/i);
    fireEvent.change(transportSelect, { target: { value: 'transit' } });

    expect(onTransportChange).toHaveBeenCalledWith('transit');
  });

  it('calls onTransportChange with null when empty option selected', () => {
    const onTransportChange = jest.fn();
    render(
      <CommutePreferencesForm {...defaultProps} onTransportChange={onTransportChange} />
    );

    const transportSelect = screen.getByLabelText(/how do you get around/i);
    fireEvent.change(transportSelect, { target: { value: '' } });

    expect(onTransportChange).toHaveBeenCalledWith(null);
  });

  it('reflects controlled maxCommuteMinutes value', () => {
    render(
      <CommutePreferencesForm {...defaultProps} maxCommuteMinutes={90} />
    );
    const commuteSelect = screen.getByLabelText(/how far will you travel/i) as HTMLSelectElement;
    expect(commuteSelect.value).toBe('90');
  });

  it('reflects controlled transportMode value', () => {
    render(
      <CommutePreferencesForm {...defaultProps} transportMode="bike" />
    );
    const transportSelect = screen.getByLabelText(/how do you get around/i) as HTMLSelectElement;
    expect(transportSelect.value).toBe('bike');
  });
});
