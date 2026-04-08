import React from 'react';
import { render, screen } from '@testing-library/react';
import CommuterBadge from '@/components/CommuterBadge';
import type { CommuterVerification } from '@/lib/came/commuterVerification';

const verified: CommuterVerification = {
  tier: 'verified',
  score: 72,
  label: 'Verified Commuter',
  badges: ['Verified', 'Schedule Set', 'Experienced'],
  commuteConfidence: 'high',
};

const newUser: CommuterVerification = {
  tier: 'new',
  score: 5,
  label: 'New on RentAHuman',
  badges: [],
  commuteConfidence: 'low',
};

describe('CommuterBadge', () => {
  it('renders the tier label', () => {
    render(<CommuterBadge verification={verified} />);
    expect(screen.getByText('Verified Commuter')).toBeInTheDocument();
  });

  it('renders commute confidence text', () => {
    render(<CommuterBadge verification={verified} />);
    expect(screen.getByText('Likely to commute')).toBeInTheDocument();
  });

  it('renders trust badges', () => {
    render(<CommuterBadge verification={verified} />);
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Schedule Set')).toBeInTheDocument();
    expect(screen.getByText('Experienced')).toBeInTheDocument();
  });

  it('renders score', () => {
    render(<CommuterBadge verification={verified} />);
    expect(screen.getByText('72/100')).toBeInTheDocument();
  });

  it('renders new user state with no badges', () => {
    render(<CommuterBadge verification={newUser} />);
    expect(screen.getByText('New on RentAHuman')).toBeInTheDocument();
    expect(screen.getByText('Near commute limit')).toBeInTheDocument();
    expect(screen.getByText('5/100')).toBeInTheDocument();
  });
});
