import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Button, Group, Paper, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { listAuditEntries } from '../../admin/api';
import ErrorMessage from '../../components/ErrorMessage';

const PAGE_SIZE = 25;

interface AuditFilters {
  who: string;
  what: string;
  from: string;
  to: string;
}

const NO_FILTERS: AuditFilters = { who: '', what: '', from: '', to: '' };

export default function AuditPage() {
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [page, setPage] = useState(0);

  const { data, error } = useQuery({
    queryKey: ['audit', applied, page],
    queryFn: () =>
      listAuditEntries({
        userId: applied.who.trim(),
        eventType: applied.what.trim(),
        from: applied.from && `${applied.from}T00:00:00Z`,
        to: applied.to && `${applied.to}T23:59:59Z`,
        page,
        size: PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });
  const setFilter = (name: keyof AuditFilters, value: string) => setDraft({ ...draft, [name]: value });
  const apply = () => {
    setApplied(draft);
    setPage(0);
  };

  return (
    <Stack gap={20}>
      <Title order={1}>Audit log</Title>
      <Paper withBorder p={20}>
        <Group align="flex-end">
          <TextInput label="Who" value={draft.who} onChange={(e) => setFilter('who', e.target.value)} />
          <TextInput
            label="What"
            placeholder="e.g. item.created"
            value={draft.what}
            onChange={(e) => setFilter('what', e.target.value)}
          />
          <TextInput label="From" type="date" value={draft.from} onChange={(e) => setFilter('from', e.target.value)} />
          <TextInput label="To" type="date" value={draft.to} onChange={(e) => setFilter('to', e.target.value)} />
          <Button variant="light" ml="auto" onClick={apply}>
            Apply
          </Button>
        </Group>
      </Paper>
      {error && <ErrorMessage error={error} />}
      <Paper withBorder>
        <Table horizontalSpacing="md" verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              {['When', 'Who', 'What', 'On', 'Details'].map((heading) => (
                <Table.Th key={heading}>{heading}</Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {data?.content.map((entry) => (
              <Table.Tr key={entry.id} style={{ whiteSpace: 'nowrap' }}>
                <Table.Td>{new Date(entry.timestamp).toLocaleString()}</Table.Td>
                <Table.Td>{entry.userId}</Table.Td>
                <Table.Td>{entry.eventType}</Table.Td>
                <Table.Td>{entry.entityId}</Table.Td>
                <Table.Td fz="xs" style={{ whiteSpace: 'normal', wordBreak: 'break-all' }}>
                  {JSON.stringify(entry.details)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        {data?.content.length === 0 && <Text p="md">No audit entries match.</Text>}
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
