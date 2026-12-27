import type { ReactNode } from 'react';
import { Button, Center, Paper, Stack, Text } from '@mantine/core';
import { useAuth } from '../shared-ui';

export default function RequireOrganization({ children }: { children: ReactNode }) {
  const { tenantId, username, logout } = useAuth();
  if (tenantId) return <>{children}</>;
  return (
    <Center mih="100vh" p="md" bg="gray.1">
      <Paper withBorder p={20} maw={480}>
        <Stack align="flex-start">
          <Text>Your account isn't assigned to an organization. Contact your administrator.</Text>
          <Text size="sm" c="dimmed">
            Signed in as {username}
          </Text>
          <Button variant="default" onClick={logout}>
            Log out
          </Button>
        </Stack>
      </Paper>
    </Center>
  );
}
