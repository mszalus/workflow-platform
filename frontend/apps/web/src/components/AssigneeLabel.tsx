import { Group, Text } from '@mantine/core';
import PersonAvatar from './PersonAvatar';

export default function AssigneeLabel({ username }: { username?: string | null }) {
  if (!username) {
    return (
      <Text span inherit c="dimmed">
        Unassigned
      </Text>
    );
  }
  return (
    <Group component="span" display="inline-flex" gap={6} wrap="nowrap" miw={0}>
      <PersonAvatar username={username} size={24} />
      <span>{username}</span>
    </Group>
  );
}
