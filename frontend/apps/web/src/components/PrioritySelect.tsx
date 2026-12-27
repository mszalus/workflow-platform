import { NativeSelect } from '@mantine/core';
import type { Priority } from '../items/api';
import { PRIORITIES } from '../items/filters';
import PriorityIcon from './PriorityIcon';

export default function PrioritySelect({
  value,
  onChange,
}: {
  value: Priority;
  onChange: (priority: Priority) => void;
}) {
  return (
    <NativeSelect
      label="Priority"
      leftSection={<PriorityIcon priority={value} />}
      value={value}
      onChange={(event) => onChange(event.target.value as Priority)}
      data={PRIORITIES}
    />
  );
}
