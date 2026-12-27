import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Checkbox,
  Fieldset,
  Group,
  NativeSelect,
  Paper,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import type { FieldSchema } from '../../shared-ui';
import { createField, deleteField } from '../../admin/api';
import ErrorMessage from '../../components/ErrorMessage';
import { listFieldDefinitions } from '../../items/api';
import { useProjects, type Project } from '../../projects/ProjectContext';

const FIELD_TYPES: { value: FieldSchema['fieldType']; label: string }[] = [
  { value: 'TEXT', label: 'Text' },
  { value: 'TEXTAREA', label: 'Long text' },
  { value: 'NUMBER', label: 'Number' },
  { value: 'DATE', label: 'Date' },
  { value: 'DATETIME', label: 'Date and time' },
  { value: 'BOOLEAN', label: 'Yes or no' },
  { value: 'DROPDOWN', label: 'Select' },
];

function typeLabel(fieldType: FieldSchema['fieldType']) {
  return FIELD_TYPES.find((type) => type.value === fieldType)?.label ?? fieldType;
}

function NewFieldForm({ project, onDone }: { project: Project; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState('');
  const [fieldKey, setFieldKey] = useState('');
  const [fieldType, setFieldType] = useState<FieldSchema['fieldType']>('TEXT');
  const [required, setRequired] = useState(false);
  const [itemTypes, setItemTypes] = useState<string[]>([]);
  const [optionLines, setOptionLines] = useState('');

  const create = useMutation({
    mutationFn: () =>
      createField({
        project: project.key,
        itemTypes,
        fieldKey,
        label,
        fieldType,
        required,
        options: optionLines
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line !== '')
          .map((line, sortOrder) => ({ label: line, value: line, sortOrder })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fieldDefinitions'] });
      onDone();
    },
  });
  const toggleItemType = (name: string) =>
    setItemTypes(itemTypes.includes(name) ? itemTypes.filter((other) => other !== name) : [...itemTypes, name]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Paper component="form" withBorder p={20} onSubmit={submit} aria-label="New field">
      <Stack gap={14}>
        <Group align="flex-start">
          <TextInput
            label="Name"
            required
            withAsterisk={false}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
          <TextInput
            label="Key"
            required
            withAsterisk={false}
            value={fieldKey}
            onChange={(event) => setFieldKey(event.target.value)}
          />
          <NativeSelect
            label="Type"
            value={fieldType}
            onChange={(event) => setFieldType(event.target.value as FieldSchema['fieldType'])}
            data={FIELD_TYPES}
          />
        </Group>
        <Checkbox label="Required" checked={required} onChange={(event) => setRequired(event.target.checked)} />
        <Fieldset legend="Item types (none means all)">
          <Group>
            {project.itemTypes.map((type) => (
              <Checkbox
                key={type.name}
                label={type.name}
                checked={itemTypes.includes(type.name)}
                onChange={() => toggleItemType(type.name)}
              />
            ))}
          </Group>
        </Fieldset>
        {fieldType === 'DROPDOWN' && (
          <Textarea
            label="Options, one per line"
            required
            withAsterisk={false}
            rows={3}
            resize="vertical"
            value={optionLines}
            onChange={(event) => setOptionLines(event.target.value)}
          />
        )}
        {create.isError && <ErrorMessage error={create.error} />}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isPending}>
            Save
          </Button>
        </Group>
      </Stack>
    </Paper>
  );
}

function ProjectFields({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const { data: definitions = [] } = useQuery({
    queryKey: ['fieldDefinitions', project.key],
    queryFn: () => listFieldDefinitions(project.key),
  });
  const remove = useMutation({
    mutationFn: deleteField,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fieldDefinitions'] }),
  });
  const confirmAndRemove = (definition: FieldSchema) => {
    if (window.confirm(`Delete the field ${definition.label}?`)) remove.mutate(definition.id);
  };

  return (
    <Stack gap={20}>
      <Group justify="space-between">
        <Title order={1}>Fields · {project.key}</Title>
        <Button onClick={() => setCreating(true)}>+ New field</Button>
      </Group>
      {creating && <NewFieldForm project={project} onDone={() => setCreating(false)} />}
      {remove.isError && <ErrorMessage error={remove.error} />}
      <Paper withBorder>
        <Table horizontalSpacing="md" verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              {['Name', 'Key', 'Type', 'Item types', 'Required', ''].map((heading) => (
                <Table.Th key={heading}>{heading}</Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {definitions.map((definition) => (
              <Table.Tr key={definition.id}>
                <Table.Td>{definition.label}</Table.Td>
                <Table.Td>{definition.fieldKey}</Table.Td>
                <Table.Td>{typeLabel(definition.fieldType)}</Table.Td>
                <Table.Td>{definition.itemTypes?.join(', ') || 'all'}</Table.Td>
                <Table.Td>{definition.required ? 'yes' : 'no'}</Table.Td>
                <Table.Td ta="right">
                  <Button
                    variant="default"
                    size="xs"
                    aria-label={`Delete ${definition.label}`}
                    onClick={() => confirmAndRemove(definition)}
                  >
                    Delete
                  </Button>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        {definitions.length === 0 && <Text p="md">This project has no custom fields.</Text>}
      </Paper>
    </Stack>
  );
}

export default function FieldsPage() {
  const { currentProject } = useProjects();
  if (!currentProject) {
    return <Text>Create a project first.</Text>;
  }
  return <ProjectFields key={currentProject.key} project={currentProject} />;
}
