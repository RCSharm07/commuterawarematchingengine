/**
 * Component tests for TasksCompletedBadge
 * TDD: Written FIRST — these should fail until implementation exists
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import TasksCompletedBadge from '@/components/TasksCompletedBadge';

describe('TasksCompletedBadge', () => {
  it('renders task count when count is greater than zero', () => {
    render(<TasksCompletedBadge count={5} />);
    expect(screen.getByText(/5/)).toBeInTheDocument();
  });

  it('renders "tasks completed" label text when count > 0', () => {
    render(<TasksCompletedBadge count={3} />);
    expect(screen.getByText(/tasks completed/i)).toBeInTheDocument();
  });

  it('renders nothing when count is 0', () => {
    const { container } = render(<TasksCompletedBadge count={0} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a checkmark indicator when count > 0', () => {
    render(<TasksCompletedBadge count={10} />);
    expect(screen.getByText(/✓/)).toBeInTheDocument();
  });

  it('displays the exact count number', () => {
    render(<TasksCompletedBadge count={42} />);
    expect(screen.getByText(/42 tasks completed/i)).toBeInTheDocument();
  });
});
