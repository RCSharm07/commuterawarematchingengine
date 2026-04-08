/**
 * Component tests for HumanProfileCard
 * TDD: Written FIRST — these should fail until implementation exists
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import HumanProfileCard from '@/components/HumanProfileCard';
import { HumanSearchResult } from '@/lib/came/types';

const baseHuman: HumanSearchResult = {
  id: 'human-1',
  name: 'Jane Doe',
  skills: ['React', 'TypeScript', 'Node.js'],
  city: 'San Francisco',
  state: 'CA',
  country: 'US',
  hourlyRate: 75,
  email: 'jane@example.com',
  maxCommuteMinutes: null,
  transportMode: null,
  isAvailableNow: false,
  tasksCompleted: 0,
  lastLoginAt: null,
};

describe('HumanProfileCard', () => {
  it('renders the human name', () => {
    render(<HumanProfileCard human={baseHuman} />);
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
  });

  it('renders all skills as tags', () => {
    render(<HumanProfileCard human={baseHuman} />);
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('TypeScript')).toBeInTheDocument();
    expect(screen.getByText('Node.js')).toBeInTheDocument();
  });

  it('renders city and state', () => {
    render(<HumanProfileCard human={baseHuman} />);
    expect(screen.getByText(/San Francisco/)).toBeInTheDocument();
    expect(screen.getByText(/CA/)).toBeInTheDocument();
  });

  it('renders hourly rate', () => {
    render(<HumanProfileCard human={baseHuman} />);
    expect(screen.getByText(/\$75/)).toBeInTheDocument();
  });

  it('shows CommuteBadge when commuteFrom is present', () => {
    const human: HumanSearchResult = {
      ...baseHuman,
      commuteFrom: 'Fremont',
      commuteMinutes: 25,
    };
    render(<HumanProfileCard human={human} />);
    expect(screen.getByText(/Fremont/)).toBeInTheDocument();
    expect(screen.getByText(/~25 min/)).toBeInTheDocument();
  });

  it('does not show CommuteBadge for local results without commuteFrom', () => {
    render(<HumanProfileCard human={baseHuman} />);
    expect(screen.queryByText(/min drive/i)).not.toBeInTheDocument();
  });

  it('shows TasksCompletedBadge when tasksCompleted > 0', () => {
    const human: HumanSearchResult = { ...baseHuman, tasksCompleted: 7 };
    render(<HumanProfileCard human={human} />);
    expect(screen.getByText(/7 tasks completed/i)).toBeInTheDocument();
  });

  it('does not show TasksCompletedBadge when tasksCompleted is 0', () => {
    render(<HumanProfileCard human={baseHuman} />);
    expect(screen.queryByText(/tasks completed/i)).not.toBeInTheDocument();
  });

  it('shows availability indicator when isAvailableNow is true', () => {
    const human: HumanSearchResult = { ...baseHuman, isAvailableNow: true };
    render(<HumanProfileCard human={human} />);
    expect(screen.getByText(/available now/i)).toBeInTheDocument();
  });

  it('does not show availability indicator when isAvailableNow is false', () => {
    render(<HumanProfileCard human={baseHuman} />);
    expect(screen.queryByText(/available now/i)).not.toBeInTheDocument();
  });
});
