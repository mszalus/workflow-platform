import { useState, type ChangeEvent } from 'react';
import { Button, CloseButton, Group, Input, NativeSelect, Paper, TextInput } from '@mantine/core';
import { joinValues, OPERATORS, splitValues, type FilterField, type FilterRow, type Operator } from '../items/filters';

interface FilterBuilderProps {
  fields: FilterField[];
  onApply: (rows: FilterRow[]) => void;
}

function ValueInput({
  row,
  field,
  onChange,
}: {
  row: FilterRow;
  field: FilterField | undefined;
  onChange: (value: string) => void;
}) {
  if (field?.isDate) {
    return (
      <TextInput
        aria-label="Value"
        type="date"
        value={row.value.slice(0, 10)}
        onChange={(event) => onChange(event.target.value ? `${event.target.value}T00:00:00Z` : '')}
      />
    );
  }
  if (field?.options && row.operator === 'in') {
    return (
      <Input
        component="select"
        multiline
        aria-label="Value"
        multiple
        value={row.value ? splitValues(row.value) : []}
        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
          onChange(joinValues(Array.from(event.target.selectedOptions, (option) => option.value)))
        }
      >
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Input>
    );
  }
  if (field?.options) {
    return (
      <NativeSelect
        aria-label="Value"
        value={row.value}
        onChange={(event) => onChange(event.target.value)}
        data={[{ value: '', label: '' }, ...field.options]}
      />
    );
  }
  return (
    <TextInput
      aria-label="Value"
      placeholder={row.operator === 'in' ? 'comma-separated values' : 'value'}
      value={row.value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export default function FilterBuilder({ fields, onApply }: FilterBuilderProps) {
  const [rows, setRows] = useState<FilterRow[]>([]);
  const [nextId, setNextId] = useState(1);

  const updateRow = (id: number, changes: Partial<FilterRow>) =>
    setRows(rows.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  const addRow = () => {
    setRows([...rows, { id: nextId, field: fields[0].key, operator: 'eq', value: '' }]);
    setNextId(nextId + 1);
  };
  const clear = () => {
    setRows([]);
    onApply([]);
  };

  return (
    <Paper withBorder p={{ base: 16, sm: 20 }}>
      <Group gap="12px 20px" align="flex-start">
        {rows.map((row) => (
          <Group key={row.id} gap="xs" align="flex-start">
            <NativeSelect
              aria-label="Field"
              value={row.field}
              onChange={(event) => updateRow(row.id, { field: event.target.value, value: '' })}
              data={fields.map((field) => ({ value: field.key, label: field.label }))}
            />
            <NativeSelect
              aria-label="Operator"
              value={row.operator}
              onChange={(event) => updateRow(row.id, { operator: event.target.value as Operator, value: '' })}
              data={OPERATORS}
            />
            <ValueInput
              row={row}
              field={fields.find((field) => field.key === row.field)}
              onChange={(value) => updateRow(row.id, { value })}
            />
            <CloseButton
              aria-label="Remove filter"
              size={36}
              onClick={() => setRows(rows.filter((other) => other.id !== row.id))}
            />
          </Group>
        ))}
        <Button variant="default" onClick={addRow}>
          + Add filter
        </Button>
        <Group gap="xs" ml="auto">
          <Button variant="default" onClick={clear}>
            Clear
          </Button>
          <Button variant="light" onClick={() => onApply(rows)}>
            Apply
          </Button>
        </Group>
      </Group>
    </Paper>
  );
}
