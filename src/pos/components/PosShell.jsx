import React from 'react';
import {
  ActionIcon,
  Alert,
  AppShell,
  Avatar,
  Badge,
  Box,
  Button,
  Drawer,
  Group,
  Menu,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  ThemeIcon,
  Title,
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
  IconLogout,
  IconMenu2,
  IconMoon,
  IconPackage,
  IconPlus,
  IconQrcode,
  IconSelector,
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
  getMobileBottomItems,
  getNavGroups,
  getPrimaryNavAction,
  navBadgeTone,
  renderNavBadgeText,
} from '../../../public/pos/shell.js';
import { SideNav } from './SideNav.jsx';

const NAV_WIDTH = 248;
const NAV_WIDTH_COMPACT = 68;
const NAV_COMPACT_KEY = 'tbb.pos.nav.compact';

/**
 * Sidebar density preference, saved per browser. Without a saved choice, landscape and
 * portrait tablets (under 62em) start compact so the content keeps its width.
 */
function useNavCompact() {
  const [compact, setCompact] = React.useState(() => {
    try {
      const stored = localStorage.getItem(NAV_COMPACT_KEY);
      if (stored === '1' || stored === '0') return stored === '1';
    } catch {
      /* storage blocked: fall back to the width rule */
    }
    return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 61.99em)').matches;
  });
  const toggle = React.useCallback(() => {
    setCompact(prev => {
      const next = !prev;
      try {
        localStorage.setItem(NAV_COMPACT_KEY, next ? '1' : '0');
      } catch {
        /* preference lasts for this session only */
      }
      return next;
    });
  }, []);
  return [compact, toggle];
}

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
  cocina: 'gray',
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
    kitchenScreen,
  } = usePos();

  const isAdmin = staffArea === 'admin';
  // "Trabajar sin cocina" hides the Cocina/Barra screens for Admin; the chef login keeps them.
  const hiddenStations = isAdmin && !kitchenScreen ? ['cocina', 'barra'] : [];
  // Modo simple: Inicio, Pedidos y Caja a la vista; the rest waits in «Más» (desktop sidebar only).
  const navGroups = getNavGroups(staffArea || 'admin', {
    exclude: ['terminados', ...hiddenStations],
    simple: isAdmin && !kitchenScreen,
  });
  const primaryAction = getPrimaryNavAction(staffArea || 'admin');
  const mobileBottomItems = getMobileBottomItems(staffArea || 'admin');
  // The Más drawer lists every destination that is not already in the bottom bar, with the same groups.
  const moreDrawerGroups = getNavGroups(staffArea || 'admin', {
    exclude: mobileBottomItems.map(item => item.id).concat(hiddenStations),
  });
  const navBadges = Object.fromEntries(
    [...navGroups.flatMap(g => g.items), ...mobileBottomItems]
      .map(item => [item.id, renderNavBadgeText(item.id, metrics)])
      .filter(([, text]) => text)
      .map(([id, text]) => [id, { text, tone: navBadgeTone(id) }])
  );
  const [navCompact, toggleNavCompact] = useNavCompact();
  const moreActive = !mobileBottomItems.some(item => item.id === activeNavId);
  const businessClosed = Boolean(businessStatus && !businessStatus.open);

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
      navbar={{
        width: navCompact ? NAV_WIDTH_COMPACT : NAV_WIDTH,
        breakpoint: 'sm',
        collapsed: { mobile: true, desktop: false },
      }}
      padding={{ base: 'sm', sm: 'lg' }}
    >
      <AppShell.Navbar className="pos-navbar">
        <SideNav
          brand={{
            logo: './logo-burgers-brother.webp',
            name: 'The Burgers Brother',
            caption: businessClosed ? 'Local cerrado hoy' : 'Sistema POS',
            captionTone: businessClosed ? 'red.7' : 'dimmed',
          }}
          groups={navGroups}
          primaryAction={primaryAction}
          primaryActive={Boolean(primaryAction) && activeNavId === primaryAction.id}
          activeId={activeNavId}
          badges={navBadges}
          compact={navCompact}
          onToggleCompact={toggleNavCompact}
          onNavigate={handleNavClick}
          iconMap={ICON_MAP}
          fallbackIcon={IconHome}
          footer={
          <Menu shadow="md" width={240} position={navCompact ? "right-end" : "top-start"} withinPortal>
            <Menu.Target>
              <UnstyledButton className="pos-sidebar-profile" aria-label="Menú de cuenta">
                <Avatar color="brandGold" variant="filled" radius="xl" size={32}>
                  {isAdmin ? 'N' : 'C'}
                </Avatar>
                {!navCompact && (
                  <>
                    <Box style={{ flex: 1, minWidth: 0 }}>
                      <Text size="sm" fw={700} lh={1.2} truncate>
                        {isAdmin ? 'Nicol' : 'Cocina'}
                      </Text>
                      <Text size="xs" c="dimmed" lh={1.2} truncate>
                        {isAdmin ? 'Administradora' : 'Preparación'}
                      </Text>
                    </Box>
                    <IconSelector size={16} opacity={0.6} />
                  </>
                )}
              </UnstyledButton>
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
          }
        />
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
                    color={navBadgeTone(item.id)}
                    style={{ position: 'absolute', top: 4, right: '18%' }}
                  >
                    {badge}
                  </Badge>
                )}
                <Text size="12px" fw={active ? 700 : 600} lh={1.1} truncate>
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
            <Text size="12px" fw={moreOpened || moreActive ? 700 : 600} lh={1.1}>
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
            <Title order={4} fz={16} fw={800} lh={1.2}>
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
                <Text size="xs" c={businessClosed ? 'red.7' : 'dimmed'} lh={1.25} truncate>
                  {businessClosed ? 'Local cerrado hoy' : 'Sistema POS'}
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
                  <Text size="12px" fw={800} c="dimmed">
                    {group.label}
                  </Text>
                  <Text size="12px" c="dimmed">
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
                                <Text size="12px" c="dimmed" lh={1.25} truncate>
                                  {DRAWER_SHORT_HINT[item.id] || item.subtitle}
                                </Text>
                              </Box>
                              {badge ? (
                                <Badge size="xs" circle color={navBadgeTone(item.id)} style={{ flexShrink: 0 }}>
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
