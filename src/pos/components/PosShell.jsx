import React, { useState } from 'react';
import {
  ActionIcon,
  Alert,
  AppShell,
  Avatar,
  Badge,
  Box,
  Button,
  Divider,
  Drawer,
  Group,
  Menu,
  NavLink,
  ScrollArea,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
  UnstyledButton,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconBook,
  IconChefHat,
  IconChevronDown,
  IconChevronRight,
  IconClipboardList,
  IconCup,
  IconHistory,
  IconHome,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconLogout,
  IconMenu2,
  IconMoon,
  IconPackage,
  IconPlus,
  IconQrcode,
  IconSettings,
  IconShieldCheck,
  IconSun,
  IconToolsKitchen2,
  IconTruck,
  IconUserCheck,
  IconVolume,
  IconVolumeOff,
  IconWallet,
} from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import {
  getDesktopSidebarGroups,
  getHeaderMeta,
  getMobileBottomItems,
  getMoreDrawerGroups,
  renderNavBadgeText,
} from '../../../public/pos/shell.js';

const SIDEBAR_PREF_KEY = 'pos-sidebar-opened';

const ICON_MAP = {
  home: IconHome,
  'clipboard-list': IconClipboardList,
  'plus-circle': IconPlus,
  'cooking-pot': IconToolsKitchen2,
  'cup-soda': IconCup,
  'check-circle-2': IconChefHat,
  'book-open': IconBook,
  package: IconPackage,
  'list-restart': IconHistory,
  truck: IconTruck,
  'user-check': IconUserCheck,
  wallet: IconWallet,
  'qr-code': IconQrcode,
  settings: IconSettings,
  'shield-check': IconShieldCheck,
};

const DRAWER_ICON_TONE = {
  'nuevo-pedido': 'brandGold',
  barra: 'gray',
  carta: 'gray',
  terminados: 'gray',
  caja: 'gray',
  inventario: 'gray',
  kardex: 'gray',
  proveedores: 'gray',
  asistencia: 'gray',
  qr: 'gray',
  configuracion: 'gray',
  roles: 'gray',
};

const DRAWER_SHORT_HINT = {
  'nuevo-pedido': 'Registrar comanda en mostrador',
  barra: 'Bebidas',
  carta: 'Ver productos',
  terminados: 'Pedidos listos',
  caja: 'Turnos y reportes',
  inventario: 'Stock e insumos',
  kardex: 'Movimientos',
  proveedores: 'Compras y RUC',
  asistencia: 'Control de turno',
  qr: 'Mesas y Delivery',
  configuracion: 'Audio e impresora',
  roles: 'Permisos POS',
};

export function PosShell({ children }) {
  const [moreOpened, { toggle: toggleMore, close: closeMore }] = useDisclosure(false);
  const { toggleColorScheme } = useMantineColorScheme();
  const computedColorScheme = useComputedColorScheme('light', { getInitialValueInEffect: true });
  const isDark = computedColorScheme === 'dark';
  const [desktopOpened, setDesktopOpened] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_PREF_KEY) !== '0';
    } catch {
      return true;
    }
  });

  const {
    staffArea,
    activeNavId,
    navigate,
    routeState,
    businessStatus,
    metrics,
    soundEnabled,
    toggleSound,
    setSelectedOrderId,
    syncNotice,
    syncNow,
  } = usePos();

  const isAdmin = staffArea === 'admin';
  const sidebarGroups = getDesktopSidebarGroups(staffArea || 'admin');
  const mobileBottomItems = getMobileBottomItems(staffArea || 'admin');
  // Nuevo pedido already sits in the bottom bar for admin, so the drawer lists Cocina instead.
  const moreDrawerGroups = getMoreDrawerGroups(staffArea || 'admin', {
    includeNuevoPedido: !mobileBottomItems.some(item => item.id === 'nuevo-pedido'),
  });
  const moreActive = !mobileBottomItems.some(item => item.id === activeNavId);
  const headerMeta = getHeaderMeta(activeNavId, {
    businessStatus,
    prepFilter: routeState.prepFilter,
    staffArea,
  });

  const toggleDesktop = () => {
    setDesktopOpened(prev => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_PREF_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const handleNavClick = id => {
    if (id === 'pedidos') setSelectedOrderId(null);
    navigate(id);
    closeMore();
  };

  const handleSignOut = async () => {
    try {
      await posApi.signOut();
    } finally {
      location.replace('./personal/');
    }
  };

  return (
    <AppShell
      header={{ height: { base: 0, sm: 56 } }}
      navbar={{
        width: 272,
        breakpoint: 'sm',
        collapsed: { mobile: true, desktop: !desktopOpened },
      }}
      padding={{ base: 'sm', sm: 'lg' }}
    >
      {/* Phones get no global header: each module's own compact bar is the only header (ModuleHeader). */}
      <AppShell.Header px="lg" visibleFrom="sm">
        <Group h="100%" justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            <Tooltip label={desktopOpened ? 'Ocultar barra lateral' : 'Mostrar barra lateral'}>
              <ActionIcon
                id="btn-toggle-desktop-sidebar"
                variant="default"
                size="lg"
                visibleFrom="sm"
                onClick={toggleDesktop}
                aria-label={desktopOpened ? 'Ocultar barra lateral' : 'Mostrar barra lateral'}
                aria-pressed={desktopOpened}
              >
                {desktopOpened ? <IconLayoutSidebarLeftCollapse size={20} /> : <IconLayoutSidebarLeftExpand size={20} />}
              </ActionIcon>
            </Tooltip>
            <Box style={{ minWidth: 0 }}>
              <Group gap="xs" align="center" wrap="nowrap">
                <Text size="xs" c="dimmed" fw={600} lh={1.15} truncate>
                  {headerMeta.contextText}
                </Text>
                {businessStatus && !businessStatus.open && (
                  <Badge color="red" variant="light" size="sm" visibleFrom="xs">
                    Local cerrado hoy
                  </Badge>
                )}
              </Group>
            </Box>
          </Group>

          <Group gap="sm" wrap="nowrap">
            <Menu shadow="md" width={240} position="bottom-end" withinPortal>
              <Menu.Target>
                <Button
                  variant="default"
                  radius="xl"
                  size="md"
                  px="sm"
                  rightSection={<IconChevronDown size={15} />}
                  aria-label="Menú de cuenta"
                >
                  <Group gap="xs" wrap="nowrap">
                    <Avatar color="brandGold" variant="filled" radius="xl" size="sm">
                      {isAdmin ? 'N' : 'C'}
                    </Avatar>
                    <Box ta="left" visibleFrom="xs">
                      <Text size="sm" fw={700} lh={1.1}>
                        {isAdmin ? 'Nicol' : 'Cocina'}
                      </Text>
                      <Text size="xs" c="dimmed" lh={1.1}>
                        {isAdmin ? 'Admin' : 'Preparación'}
                      </Text>
                    </Box>
                  </Group>
                </Button>
              </Menu.Target>

              <Menu.Dropdown>
                <Menu.Label>{isAdmin ? 'Administración · Nicol' : 'Estaciones · Cocina y Barra'}</Menu.Label>
                <Menu.Item
                  id="header-theme-toggle"
                  closeMenuOnClick={false}
                  leftSection={isDark ? <IconMoon size={18} /> : <IconSun size={18} />}
                  rightSection={
                    <Switch
                      size="xs"
                      checked={isDark}
                      readOnly
                      tabIndex={-1}
                      style={{ pointerEvents: 'none' }}
                      aria-hidden="true"
                    />
                  }
                  onClick={toggleColorScheme}
                >
                  Modo oscuro
                </Menu.Item>
                <Menu.Item
                  id="header-sound-toggle"
                  color={soundEnabled ? 'teal' : 'gray'}
                  leftSection={soundEnabled ? <IconVolume size={18} /> : <IconVolumeOff size={18} />}
                  onClick={toggleSound}
                >
                  {soundEnabled ? 'Sonido activo' : 'Silenciado'}
                </Menu.Item>
                <Menu.Divider />
                <Menu.Item color="red" leftSection={<IconLogout size={18} />} onClick={handleSignOut}>
                  Cerrar sesión
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="md">
        <AppShell.Section>
          <Group gap="sm" px="xs" py="xs">
            <Avatar src="./logo-burgers-brother.webp" radius="xl" size="md" alt="The Burgers Brother" />
            <Box>
              <Text size="md" fw={800} lh={1.15}>
                The Burgers Brother
              </Text>
              <Text size="xs" c="dimmed">
                Sistema POS · Arequipa
              </Text>
            </Box>
          </Group>
          <Divider my="sm" />
        </AppShell.Section>

        <AppShell.Section grow component={ScrollArea}>
          <Stack gap="lg">
            {sidebarGroups.map(group => (
              <Box key={group.id}>
                <Text size="xs" fw={700} tt="uppercase" c="dimmed" px="xs" mb={6}>
                  {group.label}
                </Text>
                <Stack gap={4}>
                  {group.items.map(item => {
                    const IconComp = ICON_MAP[item.icon] || IconHome;
                    const badge = renderNavBadgeText(item.id, metrics);
                    return (
                      <NavLink
                        key={item.id}
                        active={activeNavId === item.id}
                        label={<Text size="sm" fw={activeNavId === item.id ? 700 : 500}>{item.label}</Text>}
                        leftSection={<IconComp size={20} stroke={1.8} />}
                        rightSection={
                          badge ? (
                            <Badge size="sm" circle color={item.id === 'pedidos' ? 'red' : undefined}>
                              {badge}
                            </Badge>
                          ) : null
                        }
                        onClick={() => handleNavClick(item.id)}
                      />
                    );
                  })}
                </Stack>
              </Box>
            ))}
          </Stack>
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main>
        {syncNotice && (
          <Alert
            color="yellow"
            icon={<IconAlertCircle size={18} />}
            mb="md"
            title="Sincronización"
            withCloseButton={false}
          >
            <Group justify="space-between" align="center">
              <Text size="sm">{syncNotice}</Text>
              <Button size="sm" variant="light" onClick={() => syncNow({ force: true })}>
                Actualizar
              </Button>
            </Group>
          </Alert>
        )}
        <Box w="100%">{children}</Box>
      </AppShell.Main>

      <AppShell.Footer hiddenFrom="sm" className="pos-mobile-bottom-nav" px={6} py={6} withBorder={false}>
        <SimpleGrid cols={4} spacing={4} h="100%">
          {mobileBottomItems.map(item => {
            const IconComp = ICON_MAP[item.icon] || IconHome;
            const badge = renderNavBadgeText(item.id, metrics);
            const active = activeNavId === item.id;
            const primary = item.id === 'nuevo-pedido';
            return (
              <UnstyledButton
                key={item.id}
                className="pos-mobile-nav-btn"
                data-active={active ? 'true' : undefined}
                data-primary={primary ? 'true' : undefined}
                data-mobile-nav={item.id}
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                {primary ? (
                  <span className="pos-mobile-nav-primary-icon" aria-hidden="true">
                    <IconComp size={20} stroke={2.2} />
                  </span>
                ) : (
                  <IconComp size={21} stroke={active ? 2.2 : 1.75} />
                )}
                {badge && (
                  <Badge
                    size="xs"
                    circle
                    color={item.id === 'pedidos' ? 'red' : undefined}
                    style={{ position: 'absolute', top: 4, right: '18%' }}
                  >
                    {badge}
                  </Badge>
                )}
                <Text size="11px" fw={active ? 700 : 600} lh={1.1} truncate>
                  {primary ? 'Nuevo' : item.label}
                </Text>
              </UnstyledButton>
            );
          })}
          <UnstyledButton
            id="btn-mobile-more"
            className="pos-mobile-nav-btn"
            data-active={moreOpened || moreActive ? 'true' : undefined}
            onClick={toggleMore}
            aria-expanded={moreOpened}
          >
            <IconMenu2 size={21} stroke={moreOpened || moreActive ? 2.2 : 1.75} />
            <Text size="11px" fw={moreOpened || moreActive ? 700 : 600} lh={1.1}>
              Más
            </Text>
          </UnstyledButton>
        </SimpleGrid>
      </AppShell.Footer>

      <Drawer
        opened={moreOpened}
        onClose={closeMore}
        position="bottom"
        size="auto"
        hiddenFrom="sm"
        withCloseButton
        title={
          <Box>
            <Title order={4} fz={17} fw={800} lh={1.2}>
              Todos los módulos
            </Title>
          </Box>
        }
        classNames={{ content: 'pos-drawer-sheet' }}
        styles={{
          header: {
            backgroundColor: 'var(--pos-card)',
            borderBottom: '1px solid var(--pos-border)',
            padding: '12px 16px',
          },
          body: {
            padding: '12px 14px calc(18px + env(safe-area-inset-bottom))',
          },
        }}
      >
        <Stack gap="md">
          {/* Brand, date and account live here on phones instead of a persistent header. */}
          <Box className="pos-drawer-account">
            <Group gap="sm" wrap="nowrap" mb="xs">
              <Avatar src="./logo-burgers-brother.webp" radius="xl" size={36} alt="" />
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" fw={800} lh={1.2} truncate>
                  The Burgers Brother
                </Text>
                <Text size="xs" c="dimmed" lh={1.25} truncate>
                  {headerMeta.contextText}
                </Text>
              </Box>
              <Badge color="gray" variant="light" size="sm" style={{ flexShrink: 0 }}>
                {isAdmin ? 'Nicol · Admin' : 'Cocina'}
              </Badge>
            </Group>
            <SimpleGrid cols={3} spacing={6}>
              <Button
                variant="default"
                size="sm"
                h={44}
                px={6}
                leftSection={isDark ? <IconMoon size={16} /> : <IconSun size={16} />}
                onClick={toggleColorScheme}
                aria-pressed={isDark}
              >
                {isDark ? 'Oscuro' : 'Claro'}
              </Button>
              <Button
                variant="default"
                size="sm"
                h={44}
                px={6}
                color={soundEnabled ? 'teal' : 'gray'}
                leftSection={soundEnabled ? <IconVolume size={16} /> : <IconVolumeOff size={16} />}
                onClick={toggleSound}
                aria-pressed={soundEnabled}
              >
                {soundEnabled ? 'Sonido' : 'Mudo'}
              </Button>
              <Button variant="default" size="sm" h={44} px={6} color="red" leftSection={<IconLogout size={16} />} onClick={handleSignOut}>
                Salir
              </Button>
            </SimpleGrid>
          </Box>
          {moreDrawerGroups.map(group => {
            const heroItem = group.id === 'operaciones' ? group.items.find(it => it.id === 'nuevo-pedido') : null;
            const gridItems = heroItem ? group.items.filter(it => it.id !== heroItem.id) : group.items;
            const HeroIcon = heroItem ? ICON_MAP[heroItem.icon] || IconPlus : null;

            return (
              <Box key={group.id}>
                <Group justify="space-between" align="center" mb={6} px={2}>
                  <Text size="11px" fw={800} tt="uppercase" c="dimmed" style={{ letterSpacing: '0.05em' }}>
                    {group.label}
                  </Text>
                  <Text size="11px" c="dimmed">
                    {group.items.length}
                  </Text>
                </Group>

                <Stack gap="xs">
                  {heroItem && HeroIcon && (
                    <UnstyledButton
                      className="pos-drawer-hero-tile"
                      data-active={activeNavId === heroItem.id ? 'true' : undefined}
                      data-drawer-nav={heroItem.id}
                      onClick={() => handleNavClick(heroItem.id)}
                    >
                      <Group gap="sm" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                        <ThemeIcon size={40} radius="md" color="brandGold" variant="filled" style={{ flexShrink: 0 }}>
                          <HeroIcon size={20} stroke={2.1} />
                        </ThemeIcon>
                        <Box style={{ flex: 1, minWidth: 0 }}>
                          <Text size="sm" fw={800} lh={1.2}>
                            {heroItem.label}
                          </Text>
                          <Text size="xs" c="dimmed" lh={1.25} truncate>
                            {DRAWER_SHORT_HINT[heroItem.id] || heroItem.subtitle}
                          </Text>
                        </Box>
                      </Group>
                      <IconChevronRight size={18} opacity={0.7} style={{ flexShrink: 0 }} />
                    </UnstyledButton>
                  )}

                  {gridItems.length > 0 && (
                    <Box className="pos-well" p={8}>
                      <SimpleGrid cols={gridItems.length === 1 ? 1 : 2} spacing={8}>
                        {gridItems.map((item, idx) => {
                          const IconComp = ICON_MAP[item.icon] || IconHome;
                          const badge = renderNavBadgeText(item.id, metrics);
                          const active = activeNavId === item.id;
                          const iconTone = DRAWER_ICON_TONE[item.id] || 'brandGold';
                          const spanFull = gridItems.length % 2 === 1 && idx === gridItems.length - 1;
                          return (
                            <UnstyledButton
                              key={item.id}
                              className="pos-drawer-tile"
                              data-active={active ? 'true' : undefined}
                              data-drawer-nav={item.id}
                              style={spanFull ? { gridColumn: '1 / -1' } : undefined}
                              onClick={() => handleNavClick(item.id)}
                            >
                              <ThemeIcon
                                size={34}
                                radius="md"
                                color={active ? 'brandGold' : iconTone}
                                variant={active ? 'filled' : 'light'}
                                style={{ flexShrink: 0 }}
                              >
                                <IconComp size={18} stroke={1.9} />
                              </ThemeIcon>
                              <Box style={{ flex: 1, minWidth: 0 }}>
                                <Text size="sm" fw={active ? 800 : 700} lh={1.2} truncate>
                                  {item.label}
                                </Text>
                                <Text size="11px" c="dimmed" lh={1.25} truncate>
                                  {DRAWER_SHORT_HINT[item.id] || item.subtitle}
                                </Text>
                              </Box>
                              {badge ? (
                                <Badge size="xs" circle color={item.id === 'pedidos' ? 'red' : 'brandGold'} style={{ flexShrink: 0 }}>
                                  {badge}
                                </Badge>
                              ) : null}
                            </UnstyledButton>
                          );
                        })}
                      </SimpleGrid>
                    </Box>
                  )}
                </Stack>
              </Box>
            );
          })}
        </Stack>
      </Drawer>
    </AppShell>
  );
}
