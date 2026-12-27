import { priorityColor } from '../colorVariables';
import type { Priority } from '../items/api';

const PATHS: Record<Priority, string> = {
  HIGH: 'M3 9l4-4 4 4',
  MEDIUM: 'M3 5h8M3 9h8',
  LOW: 'M3 5l4 4 4-4',
};

export default function PriorityIcon({ priority }: { priority: Priority }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke={priorityColor(priority)}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[priority]} />
    </svg>
  );
}
