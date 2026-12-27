import { Checkbox, NativeSelect, Textarea, TextInput } from '@mantine/core';
import type { FieldSchema } from '../shared-ui';

interface FieldInputProps {
  definition: FieldSchema;
  value: unknown;
  onChange: (value: unknown) => void;
}

const HTML_INPUT_TYPES: Partial<Record<FieldSchema['fieldType'], string>> = {
  NUMBER: 'number',
  DATE: 'date',
  DATETIME: 'datetime-local',
};

export default function FieldInput({ definition, value, onChange }: FieldInputProps) {
  const label = definition.required ? `${definition.label} *` : definition.label;

  if (definition.fieldType === 'BOOLEAN') {
    return <Checkbox label={label} checked={value === true} onChange={(event) => onChange(event.target.checked)} />;
  }

  const shared = {
    label,
    value: value === undefined || value === null ? '' : String(value),
    required: definition.required,
    withAsterisk: false,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  if (definition.fieldType === 'DROPDOWN') {
    const options = definition.options?.map((option) => ({ value: option.value, label: option.label })) ?? [];
    return <NativeSelect {...shared} data={[{ value: '', label: '' }, ...options]} />;
  }
  if (definition.fieldType === 'TEXTAREA') return <Textarea {...shared} rows={3} resize="vertical" />;
  return (
    <TextInput
      {...shared}
      type={HTML_INPUT_TYPES[definition.fieldType] ?? 'text'}
      placeholder={definition.placeholder}
    />
  );
}
