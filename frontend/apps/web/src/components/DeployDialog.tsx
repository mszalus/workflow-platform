import { useState } from 'react';
import { Button, Group, Modal, Radio, Stack, Text, Title } from '@mantine/core';
import type { UpgradeSummary } from '../admin/api';

interface DeployDialogProps {
  summary: UpgradeSummary;
  busy: boolean;
  onCancel: () => void;
  onDeploy: (moveOpenItems: boolean) => void;
}

export default function DeployDialog({ summary, busy, onCancel, onDeploy }: DeployDialogProps) {
  const [moveOpenItems, setMoveOpenItems] = useState(false);

  return (
    <Modal
      opened
      onClose={onCancel}
      size={460}
      withCloseButton={false}
      closeOnClickOutside={false}
      closeOnEscape={false}
      centered
      transitionProps={{ duration: 0 }}
      attributes={{ content: { 'aria-label': `Deploy ${summary.workflowKey}` } }}
    >
      <Stack gap="md">
        <Title order={2}>Deploy {summary.workflowKey}</Title>
        <Text>{summary.openItems} open items use this workflow.</Text>
        <Radio
          name="openItems"
          label="Keep them on their current version"
          checked={!moveOpenItems}
          onChange={() => setMoveOpenItems(false)}
        />
        <Radio
          name="openItems"
          label="Move them to the new version"
          checked={moveOpenItems}
          onChange={() => setMoveOpenItems(true)}
        />
        <Text size="sm" c="dimmed">
          Dry run: same status {summary.sameStatus} · walked back {summary.walkedBack} · reset {summary.reset}
        </Text>
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => onDeploy(moveOpenItems)}>
            {busy ? 'Deploying...' : 'Deploy'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
