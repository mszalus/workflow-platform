import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AppShell, Burger, Button, Group, NavLink, Stack, Text } from '@mantine/core';
import { useAuth } from '../shared-ui';
import { keycloakUsersUrl } from '../auth/keycloakUrl';
import { useIsAdmin } from '../auth/useIsAdmin';
import CreateItemDialog from './CreateItemDialog';
import classes from './Layout.module.css';
import NotificationBell from './NotificationBell';
import PersonAvatar from './PersonAvatar';
import ProjectSwitcher from './ProjectSwitcher';
import { useIsPhone } from './useIsPhone';

const userLinks = [
  { to: '/my-work', label: 'My work' },
  { to: '/items', label: 'Items' },
  { to: '/board', label: 'Board' },
];

const adminLinks = [
  { to: '/admin/projects', label: 'Projects' },
  { to: '/admin/workflows', label: 'Workflows' },
  { to: '/admin/fields', label: 'Fields' },
  { to: '/admin/audit', label: 'Audit log' },
];

function NavLinks({ links, onNavigate }: { links: { to: string; label: string }[]; onNavigate: () => void }) {
  const { pathname } = useLocation();
  return links.map((link) => (
    <NavLink
      key={link.to}
      component={Link}
      to={link.to}
      label={link.label}
      active={pathname.startsWith(link.to)}
      className={classes.navLink}
      onClick={onNavigate}
    />
  ));
}

function SignedInUser({ logoutColor }: { logoutColor: string }) {
  const { username = '', tenantId, logout } = useAuth();
  return (
    <Group gap="md" justify="space-between">
      <Group gap="xs">
        <PersonAvatar username={username} size={26} />
        <Text size="sm">
          {username} · {tenantId}
        </Text>
      </Group>
      <Button variant="subtle" color={logoutColor} px="sm" onClick={logout}>
        Log out
      </Button>
    </Group>
  );
}

export default function Layout() {
  const isAdmin = useIsAdmin();
  const isPhone = useIsPhone();
  const [creating, setCreating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const createButton = <Button onClick={() => setCreating(true)}>+ Create</Button>;

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !menuOpen } }}
      padding={{ base: 'md', sm: 'xl' }}
    >
      <AppShell.Header bg="gray.9" c="white" withBorder={false}>
        <Group h="100%" px={{ base: 'xs', sm: 'md' }} justify="space-between" wrap="nowrap">
          <Group gap={isPhone ? 'xs' : 'xl'} wrap="nowrap">
            {isPhone && (
              <Burger
                opened={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                color="white"
                size="sm"
                w={44}
                h={44}
              />
            )}
            <Text fw={700} size="lg" c="brand.5">
              WFP Tracker
            </Text>
            {!isPhone && createButton}
          </Group>
          <Group gap={isPhone ? 4 : 'md'} wrap="nowrap">
            {isPhone && createButton}
            <NotificationBell />
            {!isPhone && <SignedInUser logoutColor="gray.2" />}
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="md" bg="gray.2" style={{ visibility: isPhone && !menuOpen ? 'hidden' : undefined }}>
        <Stack gap="lg" style={{ overflowY: 'auto' }}>
          <ProjectSwitcher />
          <Stack gap={2}>
            <NavLinks links={userLinks} onNavigate={closeMenu} />
          </Stack>
          {isAdmin && (
            <Stack gap={2}>
              <Text size="xs" fw={700} c="dimmed" px="sm" mb={4}>
                ADMIN
              </Text>
              <NavLinks links={adminLinks} onNavigate={closeMenu} />
              <NavLink
                component="a"
                href={keycloakUsersUrl}
                target="_blank"
                rel="noreferrer"
                label="Users and groups"
                className={classes.navLink}
              />
            </Stack>
          )}
          {isPhone && <SignedInUser logoutColor="gray" />}
        </Stack>
      </AppShell.Navbar>
      <AppShell.Main bg="gray.1">
        <Outlet />
      </AppShell.Main>
      {creating && <CreateItemDialog onClose={() => setCreating(false)} />}
    </AppShell>
  );
}
