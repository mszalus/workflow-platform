import { useState, type DragEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button, Group, Modal, NativeSelect, Paper, Radio, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { statusLineColor } from '../colorVariables';
import AssigneeLabel from '../components/AssigneeLabel';
import ItemType from '../components/ItemType';
import StatusLabel from '../components/StatusLabel';
import {
  apiErrorMessage,
  getItem,
  listItems,
  transitionItem,
  type Item,
  type StatusCategory,
  type Transition,
} from '../items/api';
import { STATUS_CATEGORIES } from '../items/filters';
import { useOpenItem } from '../items/useOpenItem';
import { useProjects, type Project } from '../projects/ProjectContext';

const MAX_ITEMS = 500;
const ALL = '';
const CLOSED_STATUS_NAME = 'Closed';

interface MoveChoice {
  transition: Transition;
  targetNames: string[];
}

interface PendingMove {
  item: Item;
  categoryLabel: string;
  choices: MoveChoice[];
}

function categoryLabel(category: StatusCategory) {
  return STATUS_CATEGORIES.find((option) => option.value === category)?.label ?? category;
}

function targetsIn(item: Item, transition: Transition, category: StatusCategory) {
  return transition.targetStatusIds
    .map((id) => item.statuses?.find((status) => status.id === id))
    .filter((status) => (status?.category ?? 'DONE') === category)
    .map((status) => status?.name ?? CLOSED_STATUS_NAME);
}

function movesInto(item: Item, category: StatusCategory): MoveChoice[] {
  return (item.transitions ?? [])
    .map((transition) => ({ transition, targetNames: targetsIn(item, transition, category) }))
    .filter((choice) => choice.targetNames.length > 0);
}

function Card({ item }: { item: Item }) {
  const openItem = useOpenItem();
  return (
    <Paper
      withBorder
      p={12}
      draggable
      onClick={openItem(item.key)}
      data-testid={`card-${item.key}`}
      onDragStart={(event) => event.dataTransfer.setData('text/plain', item.key)}
      style={{ cursor: 'pointer' }}
    >
      <Stack gap={10} fz="sm">
        <Text fz={15} style={{ overflowWrap: 'anywhere' }}>
          {item.title}
        </Text>
        <Group justify="space-between" gap="6px 8px">
          <StatusLabel name={item.statusName} category={item.statusCategory} />
          <ItemType name={item.type} />
        </Group>
        <Group justify="space-between" gap="6px 8px">
          <Link to={`/items/${item.key}`}>{item.key}</Link>
          <AssigneeLabel username={item.assignee} />
        </Group>
      </Stack>
    </Paper>
  );
}

function MovePicker({
  move,
  onCancel,
  onConfirm,
}: {
  move: PendingMove;
  onCancel: () => void;
  onConfirm: (transitionId: string) => void;
}) {
  const [selected, setSelected] = useState(move.choices[0].transition.id);

  return (
    <Modal
      opened
      onClose={onCancel}
      withCloseButton={false}
      closeOnClickOutside={false}
      closeOnEscape={false}
      centered
      transitionProps={{ duration: 0 }}
      attributes={{ content: { 'aria-label': 'Choose a transition' } }}
    >
      <Stack gap="md">
        <Title order={2}>
          Move {move.item.key} to {move.categoryLabel}
        </Title>
        {move.choices.map(({ transition, targetNames }) => (
          <Radio
            key={transition.id}
            name="transition"
            label={`${transition.name} -> ${targetNames.join(', ')}`}
            checked={selected === transition.id}
            onChange={() => setSelected(transition.id)}
          />
        ))}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(selected)}>Move</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function ProjectBoard({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const [typeFilter, setTypeFilter] = useState(ALL);
  const [assigneeFilter, setAssigneeFilter] = useState(ALL);
  const [message, setMessage] = useState<string>();
  const [pendingMove, setPendingMove] = useState<PendingMove>();

  const { data } = useQuery({
    queryKey: ['items', 'board', project.key],
    queryFn: () => listItems({ project: project.key, size: MAX_ITEMS }),
  });
  const items = data?.content ?? [];
  const assignees = [...new Set(items.flatMap((item) => item.assignee ?? []))].sort();
  const visibleItems = items.filter(
    (item) =>
      (typeFilter === ALL || item.type === typeFilter) && (assigneeFilter === ALL || item.assignee === assigneeFilter),
  );

  const runTransition = async (key: string, transitionId: string) => {
    setPendingMove(undefined);
    try {
      await transitionItem(key, transitionId);
      await queryClient.invalidateQueries({ queryKey: ['items'] });
      queryClient.removeQueries({ queryKey: ['item', key] });
    } catch (error) {
      setMessage(apiErrorMessage(error));
    }
  };

  const dropOn = async (category: StatusCategory, key: string) => {
    setMessage(undefined);
    if (items.find((item) => item.key === key)?.statusCategory === category) return;
    try {
      const item = await getItem(key);
      const choices = movesInto(item, category);
      if (choices.length === 0) {
        setMessage(`${key} cannot move from ${item.statusName} to ${categoryLabel(category)}.`);
      } else if (choices.length === 1) {
        await runTransition(key, choices[0].transition.id);
      } else {
        setPendingMove({ item, categoryLabel: categoryLabel(category), choices });
      }
    } catch (error) {
      setMessage(apiErrorMessage(error));
    }
  };

  const handleDrop = (event: DragEvent, category: StatusCategory) => {
    event.preventDefault();
    dropOn(category, event.dataTransfer.getData('text/plain'));
  };

  return (
    <Stack gap={20}>
      <Group justify="space-between">
        <Title order={1}>Board · {project.key}</Title>
        <Group gap="lg" fz="sm">
          <Group component="label" gap="xs">
            Type:{' '}
            <NativeSelect
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              data={[{ value: ALL, label: 'All' }, ...project.itemTypes.map((type) => type.name)]}
            />
          </Group>
          <Group component="label" gap="xs">
            Assignee:{' '}
            <NativeSelect
              value={assigneeFilter}
              onChange={(event) => setAssigneeFilter(event.target.value)}
              data={[{ value: ALL, label: 'All' }, ...assignees]}
            />
          </Group>
        </Group>
      </Group>
      {message && (
        <Text role="alert" size="sm" c="red">
          {message}
        </Text>
      )}
      {data && !data.last && <Text size="sm">Showing the {MAX_ITEMS} most recently updated items.</Text>}
      <SimpleGrid cols={4} spacing="md" mih="70vh">
        {STATUS_CATEGORIES.map(({ value, label }) => {
          const category = value as StatusCategory;
          const cards = visibleItems.filter((item) => item.statusCategory === category);
          return (
            <Stack
              component="section"
              key={category}
              aria-label={label}
              onDragOver={(event: DragEvent) => event.preventDefault()}
              onDrop={(event: DragEvent) => handleDrop(event, category)}
              gap={10}
              p={12}
              bg="var(--board-column-background)"
              bdrs={3}
              style={{ borderTop: `4px solid ${statusLineColor(category)}` }}
            >
              <Title order={2} fz="sm">
                {label.toUpperCase()} ({cards.length})
              </Title>
              {cards.map((item) => (
                <Card key={item.key} item={item} />
              ))}
            </Stack>
          );
        })}
      </SimpleGrid>
      {pendingMove && (
        <MovePicker
          move={pendingMove}
          onCancel={() => setPendingMove(undefined)}
          onConfirm={(transitionId) => runTransition(pendingMove.item.key, transitionId)}
        />
      )}
    </Stack>
  );
}

export default function BoardPage() {
  const { currentProject } = useProjects();
  if (!currentProject) {
    return <Text>There are no projects yet.</Text>;
  }
  return <ProjectBoard key={currentProject.key} project={currentProject} />;
}
