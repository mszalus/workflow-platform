import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button, Group, Modal, NativeSelect, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { createItem, listFieldDefinitions, type FieldValues, type Priority } from '../items/api';
import { useProjects } from '../projects/ProjectContext';
import ErrorMessage from './ErrorMessage';
import FieldInput from './FieldInput';
import PrioritySelect from './PrioritySelect';
import { useIsPhone } from './useIsPhone';

export default function CreateItemDialog({ onClose }: { onClose: () => void }) {
  const { projects, currentProject } = useProjects();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isPhone = useIsPhone();

  const [projectKey, setProjectKey] = useState(currentProject?.key ?? '');
  const project = projects.find((candidate) => candidate.key === projectKey);
  const [typeName, setTypeName] = useState(project?.itemTypes[0]?.name ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignee, setAssignee] = useState('');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [fields, setFields] = useState<FieldValues>({});

  const { data: definitions = [] } = useQuery({
    queryKey: ['fieldDefinitions', projectKey, typeName],
    queryFn: () => listFieldDefinitions(projectKey, typeName),
    enabled: projectKey !== '' && typeName !== '',
  });

  const create = useMutation({
    mutationFn: createItem,
    onSuccess: (item) => {
      queryClient.invalidateQueries({ queryKey: ['items'] });
      onClose();
      navigate(`/items/${item.key}`);
    },
  });

  const changeProject = (key: string) => {
    setProjectKey(key);
    setTypeName(projects.find((candidate) => candidate.key === key)?.itemTypes[0]?.name ?? '');
    setFields({});
  };
  const changeType = (name: string) => {
    setTypeName(name);
    setFields({});
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({
      project: projectKey,
      type: typeName,
      title,
      description,
      assignee: assignee.trim() || undefined,
      priority,
      fields,
    });
  };

  return (
    <Modal
      opened
      onClose={onClose}
      title="Create item"
      size={480}
      fullScreen={isPhone}
      closeOnClickOutside={false}
      closeOnEscape={false}
      transitionProps={{ duration: 0 }}
      closeButtonProps={{ 'aria-label': 'Close' }}
      styles={{ title: { fontSize: '1.25rem', fontWeight: 500 } }}
    >
      <form onSubmit={submit}>
        <Stack gap={14}>
          {projects.length === 0 ? (
            <Text>There are no projects yet. An admin needs to create one first.</Text>
          ) : (
            <>
              <NativeSelect
                label="Project"
                value={projectKey}
                onChange={(event) => changeProject(event.target.value)}
                data={projects.map(({ key, name }) => ({ value: key, label: `${key} - ${name}` }))}
              />
              <NativeSelect
                label="Type"
                value={typeName}
                onChange={(event) => changeType(event.target.value)}
                data={project?.itemTypes.map((type) => type.name)}
              />
              <TextInput
                label="Title"
                required
                withAsterisk={false}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
              <Textarea
                label="Description"
                rows={3}
                resize="vertical"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              <TextInput
                label="Assignee"
                placeholder="username, or leave empty"
                value={assignee}
                onChange={(event) => setAssignee(event.target.value)}
              />
              <PrioritySelect value={priority} onChange={setPriority} />
              {definitions.map((definition) => (
                <FieldInput
                  key={definition.id}
                  definition={definition}
                  value={fields[definition.fieldKey]}
                  onChange={(value) => setFields({ ...fields, [definition.fieldKey]: value })}
                />
              ))}
            </>
          )}
          {create.isError && <ErrorMessage error={create.error} />}
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={projects.length === 0 || create.isPending}>
              Create
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
