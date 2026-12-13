import React from 'react';
// Note for Agent: Ensure your typed data module exists before referencing mock/static data.

/**
 * Gold Standard: ActivityCard
 * This file serves as a reference pattern for modular, Readonly-typed components.
 */
interface ActivityCardProps {
  readonly id: string;
  readonly username: string;
  readonly action: 'MERGED' | 'COMMIT';
  readonly timestamp: string;
  readonly avatarUrl: string;
  readonly repoName: string;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({
  username,
  action,
  timestamp,
  avatarUrl,
  repoName,
}) => {
  const isMerged = action === 'MERGED';

  return (
    <div className="flex items-center justify-between gap-4 rounded-lg bg-surface-2 p-4 min-h-14 border border-border-hairline">
      <div className="flex items-center gap-4 overflow-hidden">
        <div
          className="aspect-square h-10 w-10 flex-shrink-0 rounded-full bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: `url(${avatarUrl})` }}
          aria-label={`Avatar for ${username}`}
        />

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:text-base">
          <span className="font-semibold text-fg truncate">
            {username}
          </span>

          <span
            className={`inline-block px-2 py-0.5 text-xs font-semibold rounded-full ${
              isMerged ? 'bg-amber/15 text-amber' : 'bg-success/15 text-success'
            }`}
          >
            {action}
          </span>

          <span className="text-fg-muted">in</span>

          <span className="text-fg truncate">
            {repoName}
          </span>
        </div>
      </div>

      <div className="shrink-0">
        <p className="font-mono text-xs font-normal leading-normal text-fg-muted tabular-nums">
          {timestamp}
        </p>
      </div>
    </div>
  );
};

export default ActivityCard;
