import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button, Group, Paper, Stack, Table, Text, Title, UnstyledButton } from '@mantine/core';
import AssigneeLabel from '../components/AssigneeLabel';
import ErrorMessage from '../components/ErrorMessage';
import FilterBuilder from '../components/FilterBuilder';
import ItemType from '../components/ItemType';
import PriorityLabel from '../components/PriorityLabel';
import StatusLabel from '../components/StatusLabel';
import { listFieldDefinitions, listItems, type Item } from '../items/api';
import { filterFields, toFilterParams, type FilterRow } from '../items/filters';
import { timeAgo } from '../items/timeAgo';
import { useOpenItem } from '../items/useOpenItem';
import { useProjects } from '../projects/ProjectContext';

const PAGE_SIZE = 25;

interface Column {
  label: string;
  sortField?: string;
  render: (item: Item) => React.ReactNode;
}

const COLUMNS: Column[] = [
  { label: 'Key', sortField: 'key', render: (item) => <Link to={`/items/${item.key}`}>{item.key}</Link> },
  { label: 'Title', sortField: 'title', render: (item) => item.title },
  { label: 'Type', render: (item) => <ItemType name={item.type} /> },
  {
    label: 'Status',
    sortField: 'status',
    render: (item) => <StatusLabel name={item.statusName} category={item.statusCategory} />,
  },
  { label: 'Assignee', sortField: 'assignee', render: (item) => <AssigneeLabel username={item.assignee} /> },
  { label: 'Priority', sortField: 'priority', render: (item) => <PriorityLabel priority={item.priority} /> },
  { label: 'Updated', sortField: 'updatedAt', render: (item) => timeAgo(item.updatedAt) },
];

function ProjectItems({ projectKey }: { projectKey: string }) {
  const [appliedRows, setAppliedRows] = useState<FilterRow[]>([]);
  const [sortField, setSortField] = useState('updatedAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const openItem = useOpenItem();

  const { data: definitions = [] } = useQuery({
    queryKey: ['fieldDefinitions', projectKey],
    queryFn: () => listFieldDefinitions(projectKey),
  });
  const filters = toFilterParams(appliedRows);
  const sort = `${sortField},${sortDirection}`;
  const { data, error } = useQuery({
    queryKey: ['items', projectKey, filters, sort, page],
    queryFn: () => listItems({ project: projectKey, filters, sort, page, size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const applyFilters = (rows: FilterRow[]) => {
    setAppliedRows(rows);
    setPage(0);
  };
  const sortBy = (field: string) => {
    setSortDirection(field === sortField && sortDirection === 'asc' ? 'desc' : 'asc');
    setSortField(field);
    setPage(0);
  };

  return (
    <Stack gap={20}>
      <Title order={1}>Items · {projectKey}</Title>
      <FilterBuilder fields={filterFields(definitions)} onApply={applyFilters} />
      {error && <ErrorMessage error={error} />}
      <Paper withBorder style={{ overflowX: 'auto' }}>
        <Table horizontalSpacing="md" verticalSpacing="sm" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              {COLUMNS.map((column) => (
                <Table.Th key={column.label} style={{ whiteSpace: 'nowrap' }}>
                  {column.sortField ? (
                    <UnstyledButton fz="inherit" fw="inherit" onClick={() => sortBy(column.sortField!)}>
                      {column.label}
                      {sortField === column.sortField && (sortDirection === 'asc' ? ' ↑' : ' ↓')}
                    </UnstyledButton>
                  ) : (
                    column.label
                  )}
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {data?.content.map((item) => (
              <Table.Tr key={item.key} onClick={openItem(item.key)} style={{ cursor: 'pointer' }}>
                {COLUMNS.map((column) => (
                  <Table.Td
                    key={column.label}
                    style={
                      column.label === 'Title' ? { overflowWrap: 'anywhere', minWidth: 200 } : { whiteSpace: 'nowrap' }
                    }
                  >
                    {column.render(item)}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        {data?.content.length === 0 && <Text p="md">No items match.</Text>}
      </Paper>
      {data && data.totalPages > 1 && (
        <Group gap="sm">
          <Button variant="default" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Text size="sm">
            Page {page + 1} of {data.totalPages}
          </Text>
          <Button variant="default" disabled={data.last} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </Group>
      )}
    </Stack>
  );
}

export default function ItemsPage() {
  const { currentProject } = useProjects();
  if (!currentProject) {
    return <Text>There are no projects yet.</Text>;
  }
  return <ProjectItems key={currentProject.key} projectKey={currentProject.key} />;
}
