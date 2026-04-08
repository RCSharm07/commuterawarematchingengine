import React from 'react';

interface TasksCompletedBadgeProps {
  count: number;
}

export default function TasksCompletedBadge({ count }: TasksCompletedBadgeProps) {
  if (count === 0) {
    return null;
  }

  return (
    <span className="text-sm text-gray-500">
      ✓ {count} tasks completed
    </span>
  );
}
