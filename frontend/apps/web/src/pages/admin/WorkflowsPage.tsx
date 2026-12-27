import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Group, Paper, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import type { ProcessDefinition } from '../../shared-ui';
import { downloadBpmn, listWorkflows } from '../../admin/api';
import { getWorkflowXml } from '../../items/api';

async function exportWorkflow(workflow: ProcessDefinition) {
  downloadBpmn(workflow.key, await getWorkflowXml(workflow.id));
}

export function renameProcess(xml: string, id: string, name: string) {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  const process = document.getElementsByTagNameNS('*', 'process')[0];
  const oldId = process.getAttribute('id');
  process.setAttribute('id', id);
  process.setAttribute('name', name);
  Array.from(document.getElementsByTagNameNS('*', 'BPMNPlane'))
    .filter((plane) => plane.getAttribute('bpmnElement') === oldId)
    .forEach((plane) => plane.setAttribute('bpmnElement', id));
  return new XMLSerializer().serializeToString(document);
}

function TemplateDialog({
  template,
  takenIds,
  onClose,
}: {
  template: ProcessDefinition;
  takenIds: string[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const idTaken = takenIds.includes(id);

  const open = async (event: FormEvent) => {
    event.preventDefault();
    if (idTaken) {
      return;
    }
    const xml = renameProcess(await getWorkflowXml(template.id), id, name);
    navigate('/admin/workflows/new', { state: { xml, name } });
  };

  return (
    <Paper component="form" withBorder p={20} maw={480} role="dialog" aria-label="Use as template" onSubmit={open}>
      <Stack gap={14}>
        <Text>Copy {template.name} into a new workflow of your own.</Text>
        <TextInput
          label="New workflow id"
          required
          withAsterisk={false}
          pattern="[A-Za-z_][A-Za-z0-9_\-]*"
          title="Letters, digits, _ and -, starting with a letter"
          value={id}
          onChange={(event) => setId(event.target.value)}
        />
        {idTaken && (
          <Text role="alert" size="sm" c="red">
            A workflow with this id already exists.
          </Text>
        )}
        <TextInput
          label="New workflow name"
          required
          withAsterisk={false}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Open in editor</Button>
        </Group>
      </Stack>
    </Paper>
  );
}

export default function WorkflowsPage() {
  const { data: workflows = [] } = useQuery({ queryKey: ['workflows'], queryFn: listWorkflows });
  const [template, setTemplate] = useState<ProcessDefinition>();

  return (
    <Stack gap={20}>
      <Group justify="space-between">
        <Title order={1}>Workflows</Title>
        <Button component={Link} to="/admin/workflows/new">
          + New
        </Button>
      </Group>
      {template && (
        <TemplateDialog
          template={template}
          takenIds={workflows.map((workflow) => workflow.key)}
          onClose={() => setTemplate(undefined)}
        />
      )}
      <Paper withBorder>
        <Table horizontalSpacing="md" verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Key</Table.Th>
              <Table.Th>Name</Table.Th>
              <Table.Th>Latest</Table.Th>
              <Table.Th>Actions</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {workflows.map((workflow) => (
              <Table.Tr key={workflow.id}>
                <Table.Td>{workflow.key}</Table.Td>
                <Table.Td>
                  <Group gap="xs">
                    {workflow.name}
                    {workflow.builtIn && (
                      <Badge variant="default" tt="none">
                        Built-in
                      </Badge>
                    )}
                  </Group>
                </Table.Td>
                <Table.Td>v{workflow.version}</Table.Td>
                <Table.Td>
                  <Group gap="xs">
                    {!workflow.builtIn && (
                      <Button
                        component={Link}
                        to={`/admin/workflows/${encodeURIComponent(workflow.id)}/edit`}
                        variant="default"
                        size="xs"
                      >
                        Edit
                      </Button>
                    )}
                    <Button variant="default" size="xs" onClick={() => setTemplate(workflow)}>
                      Use as template
                    </Button>
                    <Button variant="default" size="xs" onClick={() => exportWorkflow(workflow)}>
                      Export BPMN
                    </Button>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        {workflows.length === 0 && <Text p="md">No workflows deployed yet.</Text>}
      </Paper>
    </Stack>
  );
}
