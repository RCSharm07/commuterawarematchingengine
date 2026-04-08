import React from 'react';
import { HumanSearchResult } from '@/lib/came/types';
import CommuteBadge from '@/components/CommuteBadge';
import TasksCompletedBadge from '@/components/TasksCompletedBadge';
import AvailableNowIndicator from '@/components/AvailableNowIndicator';
import CommuterBadge from '@/components/CommuterBadge';

interface HumanProfileCardProps {
  human: HumanSearchResult;
}

export default function HumanProfileCard({ human }: HumanProfileCardProps) {
  const {
    name,
    skills,
    city,
    state,
    hourlyRate,
    isAvailableNow,
    tasksCompleted,
    commuteFrom,
    commuteMinutes,
  } = human;

  return (
    <div className="rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow bg-white">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-900">{name}</h3>
        <AvailableNowIndicator isAvailable={isAvailableNow} />
      </div>

      <p className="mt-1 text-sm text-gray-600">
        {city}, {state}
      </p>

      <p className="mt-1 text-sm font-medium text-gray-800">${hourlyRate}/hr</p>

      <div className="mt-2 flex flex-wrap gap-1">
        {skills.map((skill) => (
          <span
            key={skill}
            className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
          >
            {skill}
          </span>
        ))}
      </div>

      <div className="mt-2 flex flex-col gap-1">
        {commuteFrom !== undefined && commuteMinutes !== undefined && (
          <CommuteBadge
            commuteFrom={commuteFrom}
            commuteMinutes={commuteMinutes}
            state={human.commuteFromState}
          />
        )}
        <TasksCompletedBadge count={tasksCompleted} />
        {human.commuterVerification && (
          <CommuterBadge verification={human.commuterVerification} />
        )}
      </div>
    </div>
  );
}
