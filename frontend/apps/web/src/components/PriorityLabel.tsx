import { Group } from '@mantine/core';
import type { Priority } from '../items/api';
import { PRIORITIES } from '../items/filters';
import PriorityIcon from './PriorityIcon';

export default function PriorityLabel({ priority }: { priority: Priority }) {
  return (
    <Group component="span" display="inline-flex" gap={6} wrap="nowrap">
      <PriorityIcon priority={priority} />
      <span>{PRIORITIES.find((option) => option.value === priority)?.label}</span>
    </Group>
  );
}
