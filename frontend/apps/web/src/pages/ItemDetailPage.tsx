import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Anchor, Box, Button, Divider, Group, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useIsAdmin } from '../auth/useIsAdmin';
import ErrorMessage from '../components/ErrorMessage';
import FieldInput from '../components/FieldInput';
import ItemDiagram from '../components/ItemDiagram';
import ItemType from '../components/ItemType';
import PersonAvatar from '../components/PersonAvatar';
import PrioritySelect from '../components/PrioritySelect';
import Section from '../components/Section';
import StatusLabel from '../components/StatusLabel';
import {
  addComment,
  completeStep,
  deleteAttachment,
  downloadAttachment,
  getItem,
  isConflict,
  listAttachments,
  listComments,
  listHistory,
  listFieldDefinitions,
  transitionItem,
  updateItem,
  uploadAttachment,
  type FieldValues,
  type Item,
  type ItemAttachment,
  type ItemHistoryEntry,
  type Priority,
} from '../items/api';
import { timeAgo } from '../items/timeAgo';
import { useAuth } from '../shared-ui';
import classes from './ItemDetailPage.module.css';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

function useItemSaver(itemKey: string) {
  const queryClient = useQueryClient();
  return (item: Item) => {
    queryClient.setQueryData(['item', itemKey], item);
    queryClient.invalidateQueries({ queryKey: ['history', itemKey] });
    queryClient.invalidateQueries({ queryKey: ['items'] });
  };
}

function SaveFailure({ itemKey, error, onReloaded }: { itemKey: string; error: unknown; onReloaded: () => void }) {
  const queryClient = useQueryClient();
  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey: ['item', itemKey] });
    queryClient.invalidateQueries({ queryKey: ['history', itemKey] });
    onReloaded();
  };

  if (!isConflict(error)) return <ErrorMessage error={error} />;
  return (
    <Stack role="alert" gap="xs" align="flex-start">
      <Text size="sm" c="red">
        This item changed after you started editing. Reload it and enter your change again.
      </Text>
      <Button variant="default" onClick={reload}>
        Discard my changes and reload
      </Button>
    </Stack>
  );
}

function WorkflowActions({ item }: { item: Item }) {
  const saveItem = useItemSaver(item.key);
  const move = useMutation({
    mutationFn: (transitionId: string) => transitionItem(item.key, transitionId),
    onSuccess: saveItem,
  });
  const finishStep = useMutation({
    mutationFn: (stepId: string) => completeStep(item.key, stepId),
    onSuccess: saveItem,
  });
  const failure = move.error ?? finishStep.error;

  return (
    <Group gap={12}>
      <StatusLabel name={item.statusName} category={item.statusCategory} />
      {item.transitions?.map((transition) => (
        <Button
          key={transition.id}
          variant="default"
          disabled={move.isPending}
          onClick={() => move.mutate(transition.id)}
        >
          {transition.name}
        </Button>
      ))}
      {item.openSteps?.map((step) => (
        <Button
          key={step.id}
          variant="default"
          disabled={finishStep.isPending}
          onClick={() => finishStep.mutate(step.id)}
        >
          Complete: {step.name}
        </Button>
      ))}
      {failure && <ErrorMessage error={failure} />}
    </Group>
  );
}

interface DescriptionDraft {
  version: number;
  description: string;
}

interface DetailsDraft {
  version: number;
  assignee: string;
  priority: Priority;
  fields: FieldValues;
}

interface EditorProps<Draft> {
  item: Item;
  draft: Draft | null;
  setDraft: (draft: Draft | null) => void;
  onSaved: (fromVersion: number, saved: Item) => void;
}

function Description({ item, draft, setDraft, onSaved }: EditorProps<DescriptionDraft>) {
  const save = useMutation({
    mutationFn: (changes: DescriptionDraft) => updateItem(item.key, changes),
    onSuccess: (saved, { version }) => {
      onSaved(version, saved);
      setDraft(null);
    },
  });
  const stopEditing = () => {
    setDraft(null);
    save.reset();
  };

  return (
    <Section
      title="Description"
      action={
        !draft && (
          <Button
            variant="default"
            h={32}
            onClick={() => setDraft({ version: item.version, description: item.description ?? '' })}
          >
            Edit
          </Button>
        )
      }
    >
      {draft ? (
        <>
          <Textarea
            aria-label="Description"
            rows={6}
            resize="vertical"
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
          <Group gap="xs">
            <Button disabled={save.isPending} onClick={() => save.mutate(draft)}>
              Save description
            </Button>
            <Button variant="default" onClick={stopEditing}>
              Cancel
            </Button>
          </Group>
          {save.isError && <SaveFailure itemKey={item.key} error={save.error} onReloaded={stopEditing} />}
        </>
      ) : (
        <Text fz={15} lh={1.55} maw="70ch" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {item.description || 'No description.'}
        </Text>
      )}
    </Section>
  );
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Attachments({ itemKey }: { itemKey: string }) {
  const queryClient = useQueryClient();
  const { username } = useAuth();
  const isAdmin = useIsAdmin();
  const [tooLarge, setTooLarge] = useState(false);
  const { data: attachments = [] } = useQuery({
    queryKey: ['attachments', itemKey],
    queryFn: () => listAttachments(itemKey),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['attachments', itemKey] });
  const upload = useMutation({ mutationFn: (file: File) => uploadAttachment(itemKey, file), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => deleteAttachment(itemKey, id), onSuccess: refresh });
  const download = useMutation({ mutationFn: (file: ItemAttachment) => downloadAttachment(itemKey, file) });
  const failure = upload.error ?? remove.error ?? download.error;

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const fits = file.size <= MAX_ATTACHMENT_BYTES;
    setTooLarge(!fits);
    if (fits) upload.mutate(file);
  };
  const confirmDelete = (file: ItemAttachment) => {
    if (window.confirm(`Delete ${file.fileName}?`)) remove.mutate(file.id);
  };

  return (
    <Section title="Attachments">
      {attachments.map((file) => (
        <Group key={file.id} gap={12} wrap="nowrap">
          <Group gap="0 12px" flex={1} miw={0}>
            <Anchor
              component="button"
              type="button"
              size="sm"
              fw={600}
              mih={32}
              ta="left"
              style={{ overflowWrap: 'anywhere' }}
              onClick={() => download.mutate(file)}
            >
              {file.fileName}
            </Anchor>
            <Text fz={13} c="dimmed">
              {formatSize(file.sizeBytes)} · {file.uploadedBy} · {timeAgo(file.uploadedAt)}
            </Text>
          </Group>
          {(isAdmin || file.uploadedBy === username) && (
            <Button
              variant="subtle"
              color="gray"
              h={32}
              px="sm"
              flex="none"
              aria-label={`Delete ${file.fileName}`}
              onClick={() => confirmDelete(file)}
            >
              Delete
            </Button>
          )}
        </Group>
      ))}
      <Group component="label" gap="8px 12px" fz={13} c="dimmed">
        Attach a file (up to 10 MB){' '}
        <input type="file" className={classes.fileInput} disabled={upload.isPending} onChange={chooseFile} />
      </Group>
      {tooLarge && (
        <Text role="alert" size="sm" c="red">
          Files can be at most 10 MB
        </Text>
      )}
      {failure && <ErrorMessage error={failure} />}
    </Section>
  );
}

function Comments({ itemKey }: { itemKey: string }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const { data: comments = [] } = useQuery({
    queryKey: ['comments', itemKey],
    queryFn: () => listComments(itemKey),
  });
  const post = useMutation({
    mutationFn: () => addComment(itemKey, text),
    onSuccess: () => {
      setText('');
      queryClient.invalidateQueries({ queryKey: ['comments', itemKey] });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    post.mutate();
  };

  return (
    <Section title="Comments">
      {comments.map((comment) => (
        <Group key={comment.id} gap={12} wrap="nowrap" align="flex-start">
          <PersonAvatar username={comment.userId} size={32} />
          <Box flex={1} miw={0}>
            <Text fz={13} c="dimmed">
              <Text span inherit fw={600} c="var(--mantine-color-text)">
                {comment.userId}
              </Text>{' '}
              · {timeAgo(comment.createdAt)}
            </Text>
            <Text fz={15} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {comment.content}
            </Text>
          </Box>
        </Group>
      ))}
      <Group component="form" onSubmit={submit} gap="xs" wrap="nowrap">
        <TextInput
          aria-label="Add a comment"
          placeholder="Add a comment..."
          required
          value={text}
          onChange={(event) => setText(event.target.value)}
          flex={1}
        />
        <Button type="submit" variant="default" disabled={post.isPending}>
          Post
        </Button>
      </Group>
      {post.isError && <ErrorMessage error={post.error} />}
    </Section>
  );
}

const LONG_TEXT_FIELDS = ['description'];

function describeChange(entry: ItemHistoryEntry) {
  if (entry.kind === 'CREATED') return 'created';
  if (entry.kind === 'STATUS') {
    const transition = entry.transition ? ` (${entry.transition})` : '';
    const reason = entry.reason ? ` - ${entry.reason}` : '';
    return `${entry.from} -> ${entry.to}${transition}${reason}`;
  }
  const field = entry.field?.replace(/^fields\./, '') ?? '';
  if (LONG_TEXT_FIELDS.includes(field)) return `${field} changed`;
  return `${field} ${entry.from ?? 'empty'} -> ${entry.to ?? 'empty'}`;
}

function History({ itemKey }: { itemKey: string }) {
  const { data: entries = [] } = useQuery({ queryKey: ['history', itemKey], queryFn: () => listHistory(itemKey) });

  return (
    <Section title="History">
      {entries.map((entry, index) => (
        <Group key={index} gap="2px 12px" align="flex-start" fz="sm">
          <Text inherit w={64} c="dimmed">
            {timeAgo(entry.timestamp)}
          </Text>
          <Text inherit miw={72} fw={600}>
            {entry.actor}
          </Text>
          <Text inherit flex="1 1 180px" miw={0} style={{ overflowWrap: 'anywhere' }}>
            {describeChange(entry)}
          </Text>
        </Group>
      ))}
    </Section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Group gap={12} wrap="nowrap">
      <Text component="dt" size="sm" w={80} c="dimmed">
        {label}
      </Text>
      <Text component="dd" size="sm" m={0}>
        {value}
      </Text>
    </Group>
  );
}

function Details({ item, draft, setDraft, onSaved }: EditorProps<DetailsDraft>) {
  const form = draft ?? {
    version: item.version,
    assignee: item.assignee ?? '',
    priority: item.priority,
    fields: item.fields,
  };
  const { data: definitions = [] } = useQuery({
    queryKey: ['fieldDefinitions', item.project, item.type],
    queryFn: () => listFieldDefinitions(item.project, item.type),
  });
  const save = useMutation({
    mutationFn: (changes: DetailsDraft) => updateItem(item.key, { ...changes, assignee: changes.assignee.trim() }),
    onSuccess: (saved, { version }) => {
      onSaved(version, saved);
      setDraft(null);
    },
  });
  const discardDraft = () => {
    setDraft(null);
    save.reset();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(form);
  };

  return (
    <Section title="Details" className={classes.details}>
      <form onSubmit={submit}>
        <Stack gap={14} align="stretch">
          <TextInput
            label="Assignee"
            value={form.assignee}
            onChange={(event) => setDraft({ ...form, assignee: event.target.value })}
          />
          <PrioritySelect value={form.priority} onChange={(priority) => setDraft({ ...form, priority })} />
          {definitions.map((definition) => (
            <FieldInput
              key={definition.id}
              definition={definition}
              value={form.fields[definition.fieldKey]}
              onChange={(value) => setDraft({ ...form, fields: { ...form.fields, [definition.fieldKey]: value } })}
            />
          ))}
          <Button type="submit" disabled={save.isPending} style={{ alignSelf: 'flex-start' }}>
            Save changes
          </Button>
          {save.isError && <SaveFailure itemKey={item.key} error={save.error} onReloaded={discardDraft} />}
        </Stack>
      </form>
      <Divider />
      <Stack component="dl" gap={6} m={0}>
        <Fact label="Reporter" value={item.reporter} />
        <Fact label="Created" value={item.createdAt.slice(0, 10)} />
        <Fact label="Updated" value={timeAgo(item.updatedAt)} />
      </Stack>
    </Section>
  );
}

function moveToVersion<Draft extends { version: number }>(from: number, to: number) {
  return (draft: Draft | null) => (draft?.version === from ? { ...draft, version: to } : draft);
}

function ItemDetail({ item }: { item: Item }) {
  const saveItem = useItemSaver(item.key);
  const [descriptionDraft, setDescriptionDraft] = useState<DescriptionDraft | null>(null);
  const [detailsDraft, setDetailsDraft] = useState<DetailsDraft | null>(null);
  const finishSave = (fromVersion: number, saved: Item) => {
    saveItem(saved);
    setDescriptionDraft(moveToVersion(fromVersion, saved.version));
    setDetailsDraft(moveToVersion(fromVersion, saved.version));
  };

  return (
    <Stack gap={20}>
      <Stack gap={10}>
        <Group gap={8} fz="sm" c="dimmed">
          <Link to="/items">Items</Link>
          <span>/</span>
          <span>{item.key}</span>
          <ItemType name={item.type} />
        </Group>
        <Title order={1} style={{ overflowWrap: 'anywhere' }}>
          {item.title}
        </Title>
        <WorkflowActions item={item} />
      </Stack>
      <div className={classes.layout}>
        <Description item={item} draft={descriptionDraft} setDraft={setDescriptionDraft} onSaved={finishSave} />
        <Details item={item} draft={detailsDraft} setDraft={setDetailsDraft} onSaved={finishSave} />
        <Stack gap="var(--section-gap)">
          <Section title="Workflow">
            <ItemDiagram versionId={item.workflowVersionId} statusId={item.statusId} />
          </Section>
          <Attachments itemKey={item.key} />
          <Comments itemKey={item.key} />
          <History itemKey={item.key} />
        </Stack>
      </div>
    </Stack>
  );
}

export default function ItemDetailPage() {
  const { key = '' } = useParams();
  const { data: item, error } = useQuery({ queryKey: ['item', key], queryFn: () => getItem(key) });

  if (error) return <ErrorMessage error={error} />;
  if (!item) return <Text>Loading...</Text>;

  return <ItemDetail key={item.key} item={item} />;
}
