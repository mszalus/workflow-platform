import { Text } from '@mantine/core';
import { apiErrorMessage } from '../items/api';

export default function ErrorMessage({ error }: { error: unknown }) {
  return (
    <Text role="alert" size="sm" c="red">
      {apiErrorMessage(error)}
    </Text>
  );
}
