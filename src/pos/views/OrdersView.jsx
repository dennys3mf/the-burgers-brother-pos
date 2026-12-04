import React, { useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Grid,
  Group,
  Modal,
  Paper,
  ScrollArea,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconArrowLeft,
  IconCash,
  IconCheck,
  IconClipboardList,
  IconClock,
  IconMapPin,
  IconNote,
  IconPencil,
  IconPlus,
  IconPrinter,
  IconReceipt,
  IconSearch,
  IconX,
} from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import {
  extractMapsUrl,
  formatElapsedFromOrder,
  formatOrderDateParts,
  getOrderStatusMeta,
  money,
  orderOriginText,
  stripMapsUrl,
} from '../../../public/pos/views.js';
import { orderStations, stationReady } from '../../../public/preparation.js';
import { EmptyState, ModuleHeader, NoteCallout, stationBadgeColor, TONE_COLOR, ToolbarCard } from '../components/PosUi.jsx';

const ACTIVE_ORDER_STATUSES = ['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'];

export function OrdersView({ onOpenDeliveryVerify, onOpenCollect, onOpenEdit }) {
  const { state, nowMs, navigate, selectedOrderId, setSelectedOrderId, setPrintOrder, syncNow, notify, triggerCue } = usePos();
  const isMobileLayout = useMediaQuery('(max-width: 61.99em)', false);
  const [mobileShowDetail, setMobileShowDetail] = useState(() => Boolean(selectedOrderId));
  // Default to active orders; history stays one tap away. Display filter only.
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [search, setSearch] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [cancelConfirmOrder, setCancelConfirmOrder] = useState(null);

  const activeCount = useMemo(
    () => (state.orders || []).filter(o => ACTIVE_ORDER_STATUSES.includes(o.status)).length,
    [state.orders]
  );
  const pendingCount = useMemo(
    () => (state.orders || []).filter(o => o.status === 'POR_APROBAR').length,
    [state.orders]
  );

  const openOrder = id => {
    setSelectedOrderId(id);
    if (isMobileLayout) setMobileShowDetail(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es');
    return (state.orders || []).filter(o => {
      if (statusFilter === 'ACTIVE') {
        if (!ACTIVE_ORDER_STATUSES.includes(o.status)) return false;
      } else if (statusFilter === 'CANCELADO') {
        if (!['CANCELADO', 'RECHAZADO'].includes(o.status)) return false;
      } else if (statusFilter !== 'ALL' && o.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [o.code, o.customer, o.table, o.phone, o.address]
        .some(val => String(val || '').toLocaleLowerCase('es').includes(q));
    });
  }, [state.orders, statusFilter, search]);

  const activeOrder = useMemo(() => {
    if (!filtered.length) return null;
    return filtered.find(o => o.id === selectedOrderId) || filtered[0];
  }, [filtered, selectedOrderId]);

  const handleApproveMesaOrRecojo = async order => {
    setBusyAction(true);
    try {
      const res = await posApi.approveOrder(order.id, { verifiedPayment: false });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Pedido aprobado', `${order.code} pasó a preparación.`, 'teal');
      if (res?.order) setPrintOrder(res.order);
    } catch (err) {
      triggerCue('error');
      notify('Error al aprobar', err.message, 'red');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeliver = async order => {
    setBusyAction(true);
    try {
      const res = await posApi.deliverOrder(order.id);
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Pedido despachado', `${order.code} entregado (${res?.order?.boletaNum || 'Boleta emitida'}).`, 'teal');
      if (res?.order) setPrintOrder(res.order);
    } catch (err) {
      triggerCue('error');
      notify('Error al despachar', err.message, 'red');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelConfirmOrder) return;
    setBusyAction(true);
    try {
      await posApi.cancelOrder(cancelConfirmOrder.id);
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Pedido cancelado', `${cancelConfirmOrder.code} fue cancelado.`, 'gray');
      setCancelConfirmOrder(null);
    } catch (err) {
      triggerCue('error');
      notify('No se pudo cancelar', err.message, 'red');
    } finally {
      setBusyAction(false);
    }
  };

  const statusOptions = [
    { label: `Activos (${activeCount})`, value: 'ACTIVE' },
    { label: pendingCount > 0 ? `Por aprobar (${pendingCount})` : 'Por aprobar', value: 'POR_APROBAR' },
    { label: 'En preparación', value: 'EN_COCINA' },
    { label: 'Listos', value: 'LISTO_CHEF' },
    { label: 'Entregados', value: 'ENTREGADO' },
    { label: 'Cancelados', value: 'CANCELADO' },
    { label: `Todos (${(state.orders || []).length})`, value: 'ALL' },
  ];

  return (
    <Stack gap="md">
      {(!isMobileLayout || !mobileShowDetail) && (
        <>
          <ModuleHeader
            title="Pedidos"
            subtitle="Aprueba comandas QR/Delivery, edita productos, cobra y emite tickets"
            actions={
              <Button visibleFrom="sm" size="sm" leftSection={<IconPlus size={16} />} onClick={() => navigate('nuevo-pedido')}>
                Nuevo pedido
              </Button>
            }
          />

          <ToolbarCard>
            <Group justify="space-between" align="center" wrap="wrap" gap="xs">
              <SegmentedControl
                visibleFrom="sm"
                value={statusFilter}
                onChange={setStatusFilter}
                data={statusOptions}
              />
              <Select
                hiddenFrom="sm"
                w="100%"
                aria-label="Filtrar pedidos por estado"
                value={statusFilter}
                onChange={v => v && setStatusFilter(v)}
                data={statusOptions}
                allowDeselect={false}
              />
              {(state.orders || []).length > 0 && (
                <TextInput
                  leftSection={<IconSearch size={16} />}
                  placeholder="Buscar cliente, código TBB/BB o mesa..."
                  value={search}
                  onChange={e => setSearch(e.currentTarget.value)}
                  w={{ base: '100%', sm: 290 }}
                />
              )}
            </Group>
          </ToolbarCard>
        </>
      )}

      {filtered.length === 0 ? (
        <Card p="xl">
          <EmptyState
            icon={IconClipboardList}
            title="No hay pedidos"
            description={
              (state.orders || []).length === 0
                ? 'Los nuevos pedidos de salón QR, Delivery o mostrador aparecerán aquí.'
                : 'No encontramos pedidos con ese filtro o búsqueda.'
            }
            action={
              (state.orders || []).length === 0 ? (
                <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => navigate('nuevo-pedido')}>
                  Crear pedido en mostrador
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <Grid gutter="md" align="flex-start">
          {(!isMobileLayout || !mobileShowDetail) && (
            <Grid.Col span={{ base: 12, md: 5, lg: 4 }}>
              <Card p={0}>
                <ScrollArea h={isMobileLayout ? undefined : 'calc(100dvh - 280px)'}>
                  <Stack gap={0} role="list" aria-label="Pedidos">
                    {filtered.map(order => {
                      const st = getOrderStatusMeta(order);
                      const dataTone =
                        st.tone === 'error'
                          ? 'error'
                          : st.tone === 'warning'
                          ? 'warning'
                          : st.tone === 'success'
                          ? 'success'
                          : 'accent';
                      const isSelected = activeOrder?.id === order.id;
                      const dateInfo = formatOrderDateParts(order);
                      const elapsed = formatElapsedFromOrder(order, nowMs) || dateInfo.time;
                      const itemNotes = (order.items || []).filter(it => it && it.note).map(it => it.note);
                      const noteSnippet = order.note || itemNotes.join(' · ');
                      return (
                        <Box
                          key={order.id}
                          role="listitem"
                          px="md"
                          py="sm"
                          tabIndex={0}
                          className="pos-order-row"
                          data-tone={dataTone}
                          data-selected={!isMobileLayout && isSelected ? 'true' : undefined}
                          aria-current={!isMobileLayout && isSelected ? 'true' : undefined}
                          onClick={() => openOrder(order.id)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openOrder(order.id);
                            }
                          }}
                        >
                          <Group justify="space-between" wrap="nowrap" mb={4} gap="xs">
                            <Text size="sm" fw={700} truncate>
                              {orderOriginText(order)} · {order.customer}
                            </Text>
                            <Text size="sm" fw={800} className="pos-num" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                              {money(order.total)}
                            </Text>
                          </Group>
                          <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
                            <Badge size="xs" color={TONE_COLOR[st.tone] || 'brandGold'} variant="light" style={{ flexShrink: 0 }}>
                              {st.label}
                            </Badge>
                            <Text size="xs" c="dimmed" className="pos-mono" truncate>
                              {order.code} {elapsed ? `· ${elapsed}` : ''}
                            </Text>
                          </Group>
                          {noteSnippet && (
                            <Group gap={6} mt={6} wrap="nowrap" title={noteSnippet}>
                              <IconNote size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
                              <Text size="xs" truncate>
                                Nota: {noteSnippet}
                              </Text>
                            </Group>
                          )}
                        </Box>
                      );
                    })}
                  </Stack>
                </ScrollArea>
              </Card>
            </Grid.Col>
          )}

        {(!isMobileLayout || mobileShowDetail) && (
          <Grid.Col span={{ base: 12, md: 7, lg: 8 }} className={!isMobileLayout ? 'pos-sticky-aside' : undefined}>
            {isMobileLayout && (
              <Button
                variant="default"
                size="sm"
                h={40}
                mb="sm"
                leftSection={<IconArrowLeft size={16} />}
                onClick={() => setMobileShowDetail(false)}
              >
                Volver a pedidos
              </Button>
            )}
            {!activeOrder ? (
              <Card p="xl">
                <EmptyState
                  icon={IconClipboardList}
                  title="Selecciona un pedido"
                  description="Toca cualquier orden de la izquierda para revisar productos, aprobar, cobrar o imprimir."
                />
              </Card>
            ) : (
              (() => {
                const st = getOrderStatusMeta(activeOrder);
                const isDel = activeOrder.channel === 'DELIVERY';
                const mapsUrl = isDel ? extractMapsUrl(activeOrder.address) : '';
                const cleanAddr = isDel ? stripMapsUrl(activeOrder.address) || activeOrder.address : '';
                const dateInfo = formatOrderDateParts(activeOrder);
                const elapsed = formatElapsedFromOrder(activeOrder, nowMs);
                const canEdit = ['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'].includes(activeOrder.status);
                const canCancel = ['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'].includes(activeOrder.status);
                const canCollect =
                  !isDel &&
                  activeOrder.paymentStatus !== 'PAGADO' &&
                  !activeOrder.paymentRef &&
                  ['POR_APROBAR', 'EN_COCINA', 'LISTO_CHEF'].includes(activeOrder.status);
                const payHint =
                  activeOrder.paymentStatus === 'PAGADO'
                    ? `${activeOrder.paymentMethod} pagado`
                    : isDel
                    ? 'Por confirmar pago'
                    : activeOrder.channel === 'RECOJO'
                    ? 'Pago al recoger'
                    : 'Pago en mesa';

                return (
                  <Card p={{ base: 'md', sm: 'lg' }}>
                    <Stack gap="md">
                      {/* 1. Hero Header Band */}
                      <Paper p="sm" radius="md" withBorder className="pos-surface-subtle">
                        <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
                          <Box style={{ flex: '1 1 200px', minWidth: 0 }}>
                            <Group gap="xs" mb={6} wrap="wrap">
                              <Badge
                                size="md"
                                color={TONE_COLOR[st.tone] || 'brandGold'}
                                variant="filled"
                                style={{ flexShrink: 0, maxWidth: 'none' }}
                              >
                                {st.label}
                              </Badge>
                              <Badge variant="light" color="brandGold">
                                {orderOriginText(activeOrder)}
                              </Badge>
                              {elapsed && (
                                <Badge variant="outline" color="gray" leftSection={<IconClock size={12} />} className="pos-num">
                                  {elapsed}
                                </Badge>
                              )}
                            </Group>
                            <Title order={3} fz={{ base: 19, sm: 22 }} fw={800}>
                              {activeOrder.customer}
                            </Title>
                            <Text size="xs" c="dimmed" mt={2}>
                              <span className="pos-mono">{activeOrder.code}</span> · {dateInfo.date} {dateInfo.time}
                              {activeOrder.boletaNum ? ` · ${activeOrder.boletaNum}` : ''}
                            </Text>
                          </Box>

                          <Box ta={{ base: 'left', sm: 'right' }} style={{ flexShrink: 0 }}>
                            <Title order={2} fz={{ base: 24, sm: 28 }} fw={800} className="pos-num" style={{ whiteSpace: 'nowrap' }}>
                              {money(activeOrder.total)}
                            </Title>
                            <Badge color={activeOrder.paymentStatus === 'PAGADO' ? 'teal' : 'orange'} variant="light" mt={4}>
                              {payHint}
                            </Badge>
                          </Box>
                        </Group>
                      </Paper>

                      {activeOrder.status === 'EN_COCINA' && (
                        <Group gap="xs">
                          {orderStations(activeOrder).map(area => {
                            const ready = stationReady(activeOrder, area);
                            return (
                              <Badge key={area} color={ready ? 'teal' : 'orange'} variant="light" size="md">
                                {area === 'BARRA' ? 'Barra' : 'Cocina'}: {ready ? 'lista' : 'en preparación'}
                              </Badge>
                            );
                          })}
                        </Group>
                      )}

                      {/* 2. Logistics & Order Note Band */}
                      {(isDel || activeOrder.phone || cleanAddr || activeOrder.paymentRef || activeOrder.note) && (
                        <Paper p="sm" className="pos-surface-subtle" withBorder>
                          <Stack gap={6}>
                            {activeOrder.phone && (
                              <Text size="sm">
                                <strong>Teléfono:</strong> {activeOrder.phone}
                              </Text>
                            )}
                            {cleanAddr && (
                              <Text size="sm">
                                <strong>Entrega:</strong> {cleanAddr}
                              </Text>
                            )}
                            {mapsUrl && (
                              <Button
                                component="a"
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                variant="light"
                                size="xs"
                                w="fit-content"
                                leftSection={<IconMapPin size={14} />}
                              >
                                Abrir ubicación exacta en Google Maps
                              </Button>
                            )}
                            {activeOrder.paymentRef && (
                              <Text size="sm">
                                <strong>Operación ({activeOrder.paymentMethod}):</strong>{' '}
                                <span className="pos-mono">{activeOrder.paymentRef}</span>
                              </Text>
                            )}
                            {activeOrder.note && (
                              <NoteCallout mt={2}>
                                <strong>Nota del pedido:</strong> {activeOrder.note}
                              </NoteCallout>
                            )}
                          </Stack>
                        </Paper>
                      )}

                      {/* 3. Items Band */}
                      <Divider label={`Detalle del pedido (${(activeOrder.items || []).length})`} labelPosition="left" />

                      <Stack gap="xs" className="pos-well">
                        {(activeOrder.items || []).map((it, idx) => (
                          <Paper key={`${it.menuId}-${idx}`} p="sm" withBorder className="pos-order-item-card" data-tone="neutral">
                            <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
                              <Box style={{ flex: 1, minWidth: 0 }}>
                                <Group gap="xs" wrap="wrap">
                                  <Badge variant="filled" color="brandGold" size="sm" className="pos-num">
                                    {it.qty}×
                                  </Badge>
                                  <Text size="sm" fw={700}>
                                    {it.name}
                                  </Text>
                                  {it.station && (
                                    <Badge size="xs" color={stationBadgeColor(it.station)} variant="dot">
                                      {it.station}
                                    </Badge>
                                  )}
                                </Group>
                                {it.flavors?.length > 0 && (
                                  <Text size="xs" c="dimmed" mt={4}>
                                    Sabores: {it.flavors.join(', ')}
                                  </Text>
                                )}
                                {it.extras?.length > 0 && (
                                  <Text size="xs" c="dimmed">
                                    Extras: {it.extras.map(e => e.name || e).join(', ')}
                                  </Text>
                                )}
                                {it.note && (
                                  <NoteCallout mt={6}>
                                    Nota: {it.note}
                                  </NoteCallout>
                                )}
                              </Box>
                              <Text size="sm" fw={800} className="pos-num" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                                {money((Number(it.qty) || 0) * (Number(it.unitPrice) || 0))}
                              </Text>
                            </Group>
                          </Paper>
                        ))}
                      </Stack>

                      <Divider />

                      {/* 4. Action Footer (sticky on narrow screens so the main action stays in reach) */}
                      <Group
                        justify="space-between"
                        align="center"
                        wrap="wrap"
                        gap="xs"
                        className={isMobileLayout ? 'pos-detail-actions-sticky' : undefined}
                      >
                        <Group gap="xs" wrap="wrap">
                          {!['CANCELADO', 'RECHAZADO'].includes(activeOrder.status) && (
                            <Button
                              variant="default"
                              size="sm"
                              h={38}
                              leftSection={<IconPrinter size={16} />}
                              onClick={() => setPrintOrder(activeOrder)}
                            >
                              Ver comanda / ticket
                            </Button>
                          )}
                          {canCollect && activeOrder.status !== 'LISTO_CHEF' && (
                            <Button
                              variant="light"
                              color="teal"
                              size="sm"
                              h={38}
                              leftSection={<IconCash size={16} />}
                              onClick={() => onOpenCollect(activeOrder)}
                            >
                              Cobrar en caja
                            </Button>
                          )}
                          {canEdit && (
                            <Button
                              variant="default"
                              size="sm"
                              h={38}
                              leftSection={<IconPencil size={16} />}
                              onClick={() => onOpenEdit(activeOrder)}
                            >
                              Editar comanda
                            </Button>
                          )}
                          {canCancel && (
                            <Button
                              variant="subtle"
                              color="red"
                              size="sm"
                              h={38}
                              leftSection={<IconX size={16} />}
                              onClick={() => setCancelConfirmOrder(activeOrder)}
                            >
                              Cancelar
                            </Button>
                          )}
                        </Group>

                        <Group gap="xs" w={{ base: '100%', sm: 'auto' }}>
                          {activeOrder.status === 'POR_APROBAR' && isDel && (
                            <Button
                              color="teal"
                              size="md"
                              h={44}
                              fullWidth={isMobileLayout}
                              leftSection={<IconCheck size={18} />}
                              onClick={() => onOpenDeliveryVerify(activeOrder)}
                            >
                              Confirmar pago
                            </Button>
                          )}
                          {activeOrder.status === 'POR_APROBAR' && !isDel && (
                            <Button
                              size="md"
                              h={44}
                              fullWidth={isMobileLayout}
                              loading={busyAction}
                              leftSection={<IconPrinter size={18} />}
                              onClick={() => handleApproveMesaOrRecojo(activeOrder)}
                            >
                              Aprobar e imprimir
                            </Button>
                          )}
                          {activeOrder.status === 'LISTO_CHEF' && activeOrder.paymentStatus !== 'PAGADO' && (
                            <Button
                              color="teal"
                              size="md"
                              h={44}
                              fullWidth={isMobileLayout}
                              leftSection={<IconCash size={18} />}
                              onClick={() => onOpenCollect(activeOrder)}
                            >
                              Cobrar y entregar
                            </Button>
                          )}
                          {activeOrder.status === 'LISTO_CHEF' && activeOrder.paymentStatus === 'PAGADO' && (
                            <Button
                              color="teal"
                              size="md"
                              h={44}
                              fullWidth={isMobileLayout}
                              loading={busyAction}
                              leftSection={<IconCheck size={18} />}
                              onClick={() => handleDeliver(activeOrder)}
                            >
                              Despachar + ticket
                            </Button>
                          )}
                          {activeOrder.status === 'ENTREGADO' && (
                            <Button
                              variant="default"
                              size="md"
                              h={44}
                              fullWidth={isMobileLayout}
                              leftSection={<IconReceipt size={18} />}
                              onClick={() => setPrintOrder(activeOrder)}
                            >
                              Ver ticket {activeOrder.boletaNum || ''}
                            </Button>
                          )}
                        </Group>
                      </Group>
                    </Stack>
                  </Card>
                );
              })()
            )}
            </Grid.Col>
          )}
        </Grid>
      )}

      <Modal
        opened={Boolean(cancelConfirmOrder)}
        onClose={() => setCancelConfirmOrder(null)}
        title={`Cancelar pedido · ${cancelConfirmOrder?.code || ''}`}
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm">
            ¿Estás seguro de cancelar el pedido de <strong>{cancelConfirmOrder?.customer}</strong>? Si ya estaba en
            cocina, el stock descontado no se devuelve solo: ajústalo en Inventario si hace falta.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setCancelConfirmOrder(null)} disabled={busyAction}>
              Volver
            </Button>
            <Button color="red" loading={busyAction} onClick={handleConfirmCancel}>
              Confirmar cancelación
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
