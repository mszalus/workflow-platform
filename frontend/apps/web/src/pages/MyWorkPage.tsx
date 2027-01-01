import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Box, Group, Stack, Text, Title } from '@mantine/core';
import ItemType from '../components/ItemType';
import PriorityLabel from '../components/PriorityLabel';
import Section from '../components/Section';
import StatusLabel from '../components/StatusLabel';
import { useIsPhone } from '../components/useIsPhone';
import { listItems, type Item, type StatusCategory } from '../items/api';
import { timeAgo } from '../items/timeAgo';
import { useOpenItem } from '../items/useOpenItem';
import classes from './MyWorkPage.module.css';

const MAX_ITEMS = 100;
const RECENTLY_REPORTED = 5;
const DONE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const GROUPS: { category: StatusCategory; title: string }[] = [
  { category: 'IN_PROGRESS', title: 'IN PROGRESS' },
  { category: 'TODO', title: 'TO DO' },
  { category: 'OPEN', title: 'OPEN' },
  { category: 'DONE', title: 'DONE, last 7 days' },
];

function isDoneTooLongAgo(item: Item) {
  return item.statusCategory === 'DONE' && Date.now() - new Date(item.updatedAt).getTime() > DONE_WINDOW_MS;
}

function ItemLine({ item }: { item: Item }) {
  const openItem = useOpenItem();
  return (
    <Box
      className={classes.line}
      onClick={openItem(item.key)}
      pt={12}
      style={{ borderTop: '1px solid var(--mantine-color-gray-3)' }}
    >
      <Text fz={15} fw={600} mb={6} style={{ overflowWrap: 'anywhere' }}>
        {item.title}
      </Text>
      <Group gap="6px 16px" fz="sm">
        <Link to={`/items/${item.key}`}>{item.key}</Link>
        <ItemType name={item.type} />
        <StatusLabel name={item.statusName} category={item.statusCategory} />
        <PriorityLabel priority={item.priority} />
        <Text span inherit c="dimmed">
          {timeAgo(item.updatedAt)}
        </Text>
      </Group>
    </Box>
  );
}

export default function MyWorkPage() {
  const isPhone = useIsPhone();
  const { data: assigned } = useQuery({
    queryKey: ['items', 'assigned-to-me'],
    queryFn: () => listItems({ filters: ['assignee:eq:me'], size: MAX_ITEMS }),
  });
  const { data: reported } = useQuery({
    queryKey: ['items', 'reported-by-me'],
    queryFn: () => listItems({ filters: ['reporter:eq:me'], size: RECENTLY_REPORTED }),
  });
  const myItems = (assigned?.content ?? []).filter((item) => !isDoneTooLongAgo(item));

  return (
    <Stack gap={isPhone ? 16 : 20}>
      <Title order={1}>My work</Title>
      {myItems.length === 0 && <Text>Nothing is assigned to you.</Text>}
      {GROUPS.map(({ category, title }) => {
        const items = myItems.filter((item) => item.statusCategory === category);
        return (
          items.length > 0 && (
            <Section key={category} title={`${title} (${items.length})`}>
              {items.map((item) => (
                <ItemLine key={item.key} item={item} />
              ))}
            </Section>
          )
        );
      })}
      {reported && reported.content.length > 0 && (
        <Section title="Recently updated items I reported">
          {reported.content.map((item) => (
            <ItemLine key={item.key} item={item} />
          ))}
        </Section>
      )}
    </Stack>
  );
}
