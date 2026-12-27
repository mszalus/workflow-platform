import { Text } from '@mantine/core';
import { statusColors } from '../colorVariables';
import type { StatusCategory } from '../items/api';

export default function StatusLabel({ name, category }: { name: string; category: StatusCategory }) {
  return (
    <Text
      span
      size="sm"
      fw={600}
      px={12}
      py={5}
      style={{ ...statusColors(category), borderWidth: 1, borderStyle: 'solid', borderRadius: 3 }}
    >
      {name}
    </Text>
  );
}
