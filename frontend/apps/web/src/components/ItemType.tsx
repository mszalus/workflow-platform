import { Center, Group } from '@mantine/core';
import { itemTypeColor } from '../colorVariables';

export default function ItemType({ name }: { name: string }) {
  return (
    <Group component="span" display="inline-flex" gap={6} wrap="nowrap">
      <Center component="span" aria-hidden w={18} h={18} fz={12} fw={700} c="white" bg={itemTypeColor(name)} bdrs={3}>
        {name.charAt(0).toUpperCase()}
      </Center>
      <span>{name}</span>
    </Group>
  );
}
