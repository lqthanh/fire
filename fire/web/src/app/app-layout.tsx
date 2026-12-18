import {
  AppShell,
  Avatar,
  Burger,
  Group,
  Menu,
  NavLink,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconFlame,
  IconListDetails,
  IconLogout,
  IconNetwork,
} from '@tabler/icons-react';
import { Link, Outlet, useRouterState } from '@tanstack/react-router';
import { useAuth } from 'react-oidc-context';
import { useCurrentUser } from '../auth/permissions';

const NAV = [
  { to: '/rules', label: 'Firewall rules', icon: IconListDetails },
  { to: '/addresses', label: 'IP addresses', icon: IconNetwork },
] as const;

export function AppLayout() {
  const [opened, { toggle, close }] = useDisclosure();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const auth = useAuth();
  const user = useCurrentUser().data;
  const name =
    user?.name ?? user?.username ?? auth.user?.profile.preferred_username ?? '';

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding="lg"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group gap="xs">
            <Burger
              opened={opened}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
              aria-label="Menu"
            />
            <IconFlame color="var(--mantine-color-orange-6)" aria-hidden />
            <Text fw={700}>FIRE</Text>
            <Text c="dimmed" size="sm" visibleFrom="sm">
              Firewall rule management
            </Text>
          </Group>
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <UnstyledButton aria-label="Account">
                <Group gap="xs">
                  <Avatar size="sm" name={name} color="initials" />
                  <Text size="sm" visibleFrom="sm">
                    {name}
                  </Text>
                </Group>
              </UnstyledButton>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>
                Roles:{' '}
                {user?.roles
                  .filter((r) => !r.startsWith('default-'))
                  .join(', ') || 'none'}
              </Menu.Label>
              <Menu.Item
                leftSection={<IconLogout size={16} />}
                onClick={() => void auth.signoutRedirect()}
              >
                Sign out
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="xs">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            component={Link}
            to={to}
            label={label}
            leftSection={<Icon size={18} />}
            active={pathname.startsWith(to)}
            onClick={close}
          />
        ))}
      </AppShell.Navbar>
      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
