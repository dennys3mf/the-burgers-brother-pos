import React, { useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Group,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconAlertTriangle, IconCheck, IconChefHat, IconClock, IconCup, IconQrcode } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { orderStations, stationReady } from '../../../public/preparation.js';
import { formatWingFlavors } from '../../../public/catalog.js';
import { formatElapsedFromOrder, isPrepLate, orderElapsedRefMs, orderOriginText, orderTitleText } from '../../../public/pos/views.js';
import { EmptyState, ModuleHeader, NoteCallout, ToolbarCard } from '../components/PosUi.jsx';

export function KitchenView() {
  const { state, routeState, setRouteState, nowMs, syncNow, refreshAfterWrite, notify, triggerCue } = usePos();
  const [quickCode, setQuickCode] = useState('');
  const [busyId, setBusyId] = useState('');

  const station = routeState.prepStation === 'BARRA' ? 'BARRA' : 'COCINA';
  const filter = routeState.prepFilter === 'ready' ? 'ready' : 'pending';

  const { pendingOrders, readyOrders } = useMemo(() => {
    const orders = (state.orders || []).filter(
      o => ['EN_COCINA', 'LISTO_CHEF', 'ENTREGADO'].includes(o.status) && orderStations(o).includes(station)
    );
    return {
      // Oldest comanda first so the one waiting longest is always top left. Display order only.
      pendingOrders: orders
        .filter(o => o.status !== 'ENTREGADO' && !stationReady(o, station))
        .sort((a, b) => (orderElapsedRefMs(a) || 0) - (orderElapsedRefMs(b) || 0)),
      readyOrders: orders.filter(o => stationReady(o, station)),
    };
  }, [state.orders, station]);

  const stationOrders = filter === 'ready' ? readyOrders : pendingOrders;
  const EmptyStationIcon = filter === 'ready' ? IconCheck : station === 'BARRA' ? IconCup : IconChefHat;

  const handleComplete = async (order, targetStation = station) => {
    setBusyId(order.id);
    try {
      await posApi.completeStation(order.id, targetStation);
      refreshAfterWrite();
      triggerCue('order-ready');
      notify('Comanda lista', `${order.code} completada en ${targetStation === 'BARRA' ? 'Barra' : 'Cocina'}.`, 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error en KDS', err.message, 'red');
    } finally {
      setBusyId('');
    }
  };

  const handleQuickSubmit = e => {
    e.preventDefault();
    const raw = quickCode.trim().toUpperCase();
    const code = raw.replace(/^(?:TBB|BB)-/, '');
    const order =
      code &&
      (state.orders || []).find(
        entry =>
          entry.num === code ||
          entry.code === raw ||
          entry.code === 'BB-' + code.padStart(3, '0') ||
          entry.code === 'TBB-' + code.padStart(4, '0')
      );
    if (!order) {
      notify('No encontrada', 'No se encontró ninguna comanda activa con ese código.', 'red');
      return;
    }
    const areas = orderStations(order);
    const targetStation = areas.includes(station) ? station : areas[0] || station;
    setQuickCode('');
    handleComplete(order, targetStation);
  };

  return (
    <Stack gap="md">
      <ModuleHeader title={station === 'BARRA' ? 'Barra' : 'Cocina'} />

      <ToolbarCard>
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <SegmentedControl
            value={filter}
            onChange={v => setRouteState(prev => ({ ...prev, prepFilter: v }))}
            data={[
              { label: `Pendientes (${pendingOrders.length})`, value: 'pending' },
              { label: `Terminados (${readyOrders.length})`, value: 'ready' },
            ]}
          />

          {pendingOrders.length > 0 && (
            <form onSubmit={handleQuickSubmit} className="pos-kds-quick">
              <Group gap="xs" wrap="nowrap">
                <TextInput
                  leftSection={<IconQrcode size={16} />}
                  placeholder="Código BB-001"
                  value={quickCode}
                  onChange={e => setQuickCode(e.currentTarget.value)}
                  style={{ flex: 1, minWidth: 0 }}
                  aria-label="Código de la comanda"
                />
                <Button type="submit" variant="default" loading={Boolean(busyId)}>
                  Marcar lista
                </Button>
              </Group>
            </form>
          )}
        </Group>
      </ToolbarCard>

      {stationOrders.length === 0 ? (
        <EmptyState
          icon={EmptyStationIcon}
          title={
            filter === 'ready'
              ? 'No hay comandas terminadas'
              : station === 'BARRA'
              ? 'No hay bebidas pendientes'
              : 'No hay platos pendientes'
          }
          description={
            filter === 'ready'
              ? 'Las comandas completadas de hoy aparecerán aquí.'
              : 'Los nuevos pedidos aparecerán aquí.'
          }
        />
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {stationOrders.map(order => {
            const elapsed = formatElapsedFromOrder(order, nowMs) || 'Reciente';
            const stationItems = (order.items || []).filter(
              it => (it.station || 'COCINA') === station && it.menuId !== 'taper' && it.menuId !== 'delivery-card-fee'
            );
            const isReady = stationReady(order, station);
            const isLate = !isReady && isPrepLate(order, nowMs);
            const tone = isReady ? 'success' : isLate ? 'error' : 'warning';

            return (
              <Card
                key={order.id}
                p="md"
                className="pos-kpi-card pos-kds-card"
                data-tone={tone}
                data-late={isLate ? 'true' : undefined}
              >
                <Box>
                  <Group justify="space-between" align="center" mb="xs">
                    <Badge size="lg" color={isReady ? 'teal' : 'gray'} variant="light" className="pos-mono">
                      {order.code}
                    </Badge>
                    <Badge
                      size="lg"
                      color={isReady ? 'teal' : isLate ? 'red' : 'orange'}
                      variant={isLate ? 'filled' : 'light'}
                      leftSection={isLate ? <IconAlertTriangle size={14} /> : <IconClock size={14} />}
                      className="pos-num"
                      title={isLate ? 'Comanda demorada' : undefined}
                      aria-label={isLate ? `Demorada: ${elapsed}` : undefined}
                    >
                      {elapsed}
                    </Badge>
                  </Group>

                  <Title order={4} fz={16} fw={800} lh={1.3}>
                    {orderTitleText(order)}
                  </Title>

                  {order.note && (
                    <NoteCallout mt={8}>
                      <strong>Nota del pedido:</strong> {order.note}
                    </NoteCallout>
                  )}

                  <Divider my="sm" />

                  <Stack gap="xs" className="pos-well">
                    {stationItems.map((it, idx) => (
                      <Paper key={`${it.menuId}-${idx}`} p="sm" className="pos-order-item-card" data-tone={isReady ? 'success' : 'accent'} withBorder>
                        <Group gap="xs" align="flex-start" wrap="nowrap">
                          <Badge size="lg" variant="filled" color="brandGold" className="pos-num" style={{ flexShrink: 0 }}>
                            {it.qty}×
                          </Badge>
                          <Box style={{ flex: 1, minWidth: 0 }}>
                            <Text size="md" fw={700} lh={1.3}>
                              {it.name}
                              {it.takeaway && (
                                <Badge component="span" color="teal" variant="filled" size="md" ml={6}>
                                  Para llevar
                                </Badge>
                              )}
                            </Text>
                            {it.flavors?.length > 0 && (
                              <Text size="sm" c="dimmed" mt={3}>
                                Sabores: {formatWingFlavors(it.flavors)}
                              </Text>
                            )}
                            {it.extras?.length > 0 && (
                              <Text size="sm" c="dimmed">
                                + Extras: {it.extras.map(e => e.name || e).join(', ')}
                              </Text>
                            )}
                            {it.note && (
                              <NoteCallout mt={6}>
                                Nota: {it.note}
                              </NoteCallout>
                            )}
                          </Box>
                        </Group>
                      </Paper>
                    ))}
                  </Stack>
                </Box>

                {isReady ? (
                  <Badge mt="md" size="lg" color="teal" variant="light" leftSection={<IconCheck size={14} />} fullWidth h={36}>
                    Listo en {station === 'BARRA' ? 'Barra' : 'Cocina'}
                  </Badge>
                ) : (
                  <Button
                    mt="md"
                    fullWidth
                    size="md"
                    h={46}
                    color="teal"
                    loading={busyId === order.id}
                    leftSection={<IconCheck size={18} />}
                    onClick={() => handleComplete(order, station)}
                  >
                    Marcar listo ({station === 'BARRA' ? 'Barra' : 'Cocina'})
                  </Button>
                )}
              </Card>
            );
          })}
        </SimpleGrid>
      )}
    </Stack>
  );
}
