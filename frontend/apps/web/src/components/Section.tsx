import type { ReactNode } from 'react';
import { Group, Paper, Stack, Title } from '@mantine/core';

interface SectionProps {
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export default function Section({ title, action, className, children }: SectionProps) {
  return (
    <Paper component="section" withBorder p={{ base: 16, sm: 20 }} className={className}>
      <Stack gap={12}>
        <Group justify="space-between" mih={32}>
          <Title order={2}>{title}</Title>
          {action}
        </Group>
        {children}
      </Stack>
    </Paper>
  );
}
