import { Center } from '@mantine/core';
import { personColors } from '../colorVariables';

export default function PersonAvatar({ username, size }: { username: string; size: number }) {
  return (
    <Center
      component="span"
      aria-hidden
      w={size}
      h={size}
      fz={size / 2}
      fw={700}
      style={{ ...personColors(username), borderRadius: '50%', flex: 'none' }}
    >
      {username.charAt(0).toUpperCase()}
    </Center>
  );
}
