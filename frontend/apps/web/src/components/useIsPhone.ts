import { useMediaQuery } from '@mantine/hooks';

export function useIsPhone() {
  return useMediaQuery('(max-width: 47.99em)', undefined, { getInitialValueInEffect: false });
}
