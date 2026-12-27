import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Group, NativeSelect, Paper, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { createProject, listWorkflows, updateProject } from '../../admin/api';
import ErrorMessage from '../../components/ErrorMessage';
import { useProjects, type Project } from '../../projects/ProjectContext';

interface ItemTypeRow {
  id: number;
  name: string;
  workflowKey: string;
  saved: boolean;
}

function ProjectForm({ project, onDone }: { project?: Project; onDone: () => void }) {
  const queryClient = useQueryClient();
  const { data: workflows = [] } = useQuery({ queryKey: ['workflows'], queryFn: listWorkflows });
  const [key, setKey] = useState(project?.key ?? '');
  const [name, setName] = useState(project?.name ?? '');
  const [rows, setRows] = useState<ItemTypeRow[]>(
    project
      ? project.itemTypes.map((type, index) => ({ id: index, ...type, saved: true }))
      : [{ id: 0, name: '', workflowKey: '', saved: false }],
  );
  const [nextId, setNextId] = useState(rows.length);

  const save = useMutation({
    mutationFn: () => {
      const itemTypes = rows.map((row) => ({ name: row.name, workflowKey: row.workflowKey }));
      return project ? updateProject(project.key, { name, itemTypes }) : createProject({ key, name, itemTypes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      onDone();
    },
  });

  const updateRow = (id: number, changes: Partial<ItemTypeRow>) =>
    setRows(rows.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  const addRow = () => {
    setRows([...rows, { id: nextId, name: '', workflowKey: '', saved: false }]);
    setNextId(nextId + 1);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <Paper
      component="form"
      withBorder
      p={20}
      onSubmit={submit}
      aria-label={project ? `Edit project ${project.key}` : 'New project'}
    >
      <Stack gap={14}>
        <Group align="flex-start">
          <TextInput
            label="Key"
            required
            withAsterisk={false}
            disabled={!!project}
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
          <TextInput
            label="Name"
            required
            withAsterisk={false}
            flex={1}
            maw={400}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Group>
        <Title order={2}>Item types</Title>
        {workflows.length === 0 && <Text size="sm">Deploy a workflow first: every item type needs one.</Text>}
        {rows.map((row) => (
          <Group key={row.id} gap="xs">
            <TextInput
              aria-label="Item type name"
              required
              disabled={row.saved}
              value={row.name}
              onChange={(event) => updateRow(row.id, { name: event.target.value })}
            />
            <Text size="sm">uses workflow</Text>
            <NativeSelect
              aria-label="Workflow"
              required
              disabled={row.saved}
              value={row.workflowKey}
              onChange={(event) => updateRow(row.id, { workflowKey: event.target.value })}
            >
              <option value="" />
              {row.saved && !workflows.some((workflow) => workflow.key === row.workflowKey) && (
                <option value={row.workflowKey}>{row.workflowKey}</option>
              )}
              {workflows.map((workflow) => (
                <option key={workflow.key} value={workflow.key}>
                  {workflow.builtIn ? `${workflow.key} (built-in)` : workflow.key}
                </option>
              ))}
            </NativeSelect>
            {rows.length > 1 && (
              <Button variant="default" onClick={() => setRows(rows.filter((other) => other.id !== row.id))}>
                Remove
              </Button>
            )}
          </Group>
        ))}
        <Button variant="default" onClick={addRow} style={{ alignSelf: 'flex-start' }}>
          + Add item type
        </Button>
        {save.isError && <ErrorMessage error={save.error} />}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            Save
          </Button>
        </Group>
      </Stack>
    </Paper>
  );
}

export default function ProjectsPage() {
  const { projects } = useProjects();
  const [creating, setCreating] = useState(false);
  const [editingKey, setEditingKey] = useState<string>();
  const editedProject = projects.find((project) => project.key === editingKey);

  const startCreating = () => {
    setEditingKey(undefined);
    setCreating(true);
  };
  const startEditing = (key: string) => {
    setCreating(false);
    setEditingKey(key);
  };
  const closeForm = () => {
    setCreating(false);
    setEditingKey(undefined);
  };

  return (
    <Stack gap={20}>
      <Group justify="space-between">
        <Title order={1}>Projects</Title>
        <Button onClick={startCreating}>+ New project</Button>
      </Group>
      {creating && <ProjectForm onDone={closeForm} />}
      {editedProject && <ProjectForm key={editedProject.key} project={editedProject} onDone={closeForm} />}
      <Paper withBorder>
        <Table horizontalSpacing="md" verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Key</Table.Th>
              <Table.Th>Name</Table.Th>
              <Table.Th>Item types -&gt; workflow</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {projects.map((project) => (
              <Table.Tr key={project.key}>
                <Table.Td>{project.key}</Table.Td>
                <Table.Td>{project.name}</Table.Td>
                <Table.Td>{project.itemTypes.map((type) => `${type.name} -> ${type.workflowKey}`).join(', ')}</Table.Td>
                <Table.Td ta="right">
                  <Button
                    variant="default"
                    size="xs"
                    aria-label={`Edit ${project.key}`}
                    onClick={() => startEditing(project.key)}
                  >
                    Edit
                  </Button>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Paper>
    </Stack>
  );
}
