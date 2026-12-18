import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Anchor,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Group,
  Menu,
  Modal,
  NumberInput,
  Popover,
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
  IconArrowsSort,
  IconCash,
  IconCheck,
  IconChefHat,
  IconCircleCheck,
  IconCircleDashed,
  IconClipboardList,
  IconClock,
  IconClockCog,
  IconDots,
  IconMapPin,
  IconNote,
  IconPencil,
  IconPlus,
  IconPrinter,
  IconReceipt,
  IconSearch,
  IconTrash,
  IconX,
  IconArrowBackUp,
} from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import {
  extractMapsUrl,
  formatElapsedFromOrder,
  formatOrderDateParts,
  money,
  orderOriginText,
  orderTitleText,
  stripMapsUrl,
} from '../../../public/pos/views.js';
import {
  ACTIVE_ORDER_STATUSES,
  DEFAULT_DELAY_THRESHOLDS,
  normalizeDelayThresholds,
  ORDER_SORT_OPTIONS,
  orderActionPolicy,
  orderDelayLevel,
  orderPaymentSummary,
  orderPrepStatus,
  orderSimpleStatus,
  orderStationSplit,
  sortOrders,
} from '../../../public/pos/order-board.js';
import { orderStations } from '../../../public/preparation.js';
import { formatWingFlavors } from '../../../public/catalog.js';
import { EmptyState, ModuleHeader, TONE_COLOR } from '../components/PosUi.jsx';

// Per-browser display preferences; never sent to the server.
const DELAY_STORAGE_KEY = 'tbb.pos.orders.delay';
const SORT_STORAGE_KEY = 'tbb.pos.orders.sort';

function readStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: the preference lasts for this session only */
  }
}

const toneText = tone => (tone === 'neutral' ? 'dimmed' : `${TONE_COLOR[tone] || 'gray'}.7`);

function DelayTag({ level, children }) {
  return (
    <span className="pos-delay" data-level={level}>
      <IconClock size={12} stroke={2} aria-hidden="true" />
      {children}
    </span>
  );
}

function KvRow({ label, children, c, fw = 600 }) {
  return (
    <Group justify="space-between" wrap="nowrap" gap="sm" className="pos-od-kv">
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text size="sm" fw={fw} c={c} className="pos-num" ta="right">
        {children}
      </Text>
    </Group>
  );
}

export function OrdersView({ onOpenDeliveryVerify, onOpenCollect, onOpenCollectFinish, onOpenEdit }) {
  const {
    state,
    businessStatus,
    nowMs,
    navigate,
    selectedOrderId,
    setSelectedOrderId,
    setPrintOrder,
    syncNow, refreshAfterWrite,
    notify,
    triggerCue,
    kitchenScreen,
    autoPrint,
  } = usePos();
  const today = businessStatus?.businessDate || '';
  // Another day is read from /api/orders?date=; today comes from the live state.
  const [viewDate, setViewDate] = useState('');
  const [historyOrders, setHistoryOrders] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const viewingHistory = Boolean(viewDate) && viewDate !== today;
  const sourceOrders = useMemo(
    () => (viewingHistory ? historyOrders : state.orders || []),
    [viewingHistory, historyOrders, state.orders]
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('Pedido de prueba');
  const [deleting, setDeleting] = useState(false);

  const loadHistory = useCallback(
    async date => {
      setLoadingHistory(true);
      try {
        const res = await posApi.getOrders(date);
        setHistoryOrders(res?.orders || []);
      } catch (err) {
        notify('No se pudieron cargar los pedidos', err.message, 'red');
        setHistoryOrders([]);
      } finally {
        setLoadingHistory(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    if (viewingHistory) loadHistory(viewDate);
  }, [viewingHistory, viewDate, loadHistory]);

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };
  const toggleSelected = id =>
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const selectedOrders = sourceOrders.filter(o => selectedIds.has(o.id));
  const selectedPaid = selectedOrders.filter(o => o.paymentStatus === 'PAGADO' || o.boletaNum);
  const selectedPaidTotal = selectedPaid.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await posApi.deleteOrders([...selectedIds], deleteReason.trim());
      refreshAfterWrite();
      if (viewingHistory) await loadHistory(viewDate);
      triggerCue('action-success');
      const count = res?.deleted?.length || 0;
      notify('Pedidos eliminados', `${count} ${count === 1 ? 'pedido eliminado' : 'pedidos eliminados'}.`, 'gray');
      setDeleteOpen(false);
      exitSelectMode();
    } catch (err) {
      triggerCue('error');
      notify('No se pudieron eliminar', err.message, 'red');
    } finally {
      setDeleting(false);
    }
  };
  const isMobileLayout = useMediaQuery('(max-width: 61.99em)', false);
  const [mobileShowDetail, setMobileShowDetail] = useState(() => Boolean(selectedOrderId));
  // Default to active orders; history stays one tap away. Display filter only.
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState(() => {
    const stored = readStored(SORT_STORAGE_KEY, 'priority');
    return ORDER_SORT_OPTIONS.some(o => o.value === stored) ? stored : 'priority';
  });
  const [delay, setDelay] = useState(() => normalizeDelayThresholds(readStored(DELAY_STORAGE_KEY, DEFAULT_DELAY_THRESHOLDS)));
  const [busyAction, setBusyAction] = useState(false);
  const [cancelConfirmOrder, setCancelConfirmOrder] = useState(null);
  const [unpayConfirmOrder, setUnpayConfirmOrder] = useState(null);
  const [cancelWasPrepared, setCancelWasPrepared] = useState('no');
  const cancelAfterApproval = Boolean(cancelConfirmOrder) && cancelConfirmOrder.status !== 'POR_APROBAR';

  useEffect(() => writeStored(SORT_STORAGE_KEY, sortMode), [sortMode]);
  useEffect(() => writeStored(DELAY_STORAGE_KEY, delay), [delay]);

  const activeCount = useMemo(
    () => sourceOrders.filter(o => ACTIVE_ORDER_STATUSES.includes(o.status)).length,
    [sourceOrders]
  );
  const pendingCount = useMemo(
    () => sourceOrders.filter(o => o.status === 'POR_APROBAR').length,
    [sourceOrders]
  );

  const openOrder = id => {
    setSelectedOrderId(id);
    if (isMobileLayout) setMobileShowDetail(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es');
    const matches = sourceOrders.filter(o => {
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
    return sortOrders(matches, sortMode, nowMs, delay);
  }, [sourceOrders, statusFilter, search, sortMode, nowMs, delay]);

  const activeOrder = useMemo(() => {
    if (!filtered.length) return null;
    return filtered.find(o => o.id === selectedOrderId) || filtered[0];
  }, [filtered, selectedOrderId]);

  const handleApproveMesaOrRecojo = async order => {
    setBusyAction(true);
    try {
      const res = await posApi.approveOrder(order.id, { verifiedPayment: false });
      refreshAfterWrite(res?.order);
      triggerCue('action-success');
      notify('Pedido aprobado', `${order.code} pasó a preparación.`, 'teal');
      if (res?.order) setPrintOrder({ ...res.order, printKind: 'comanda' });
    } catch (err) {
      triggerCue('error');
      notify('Error al aprobar', err.message, 'red');
    } finally {
      setBusyAction(false);
    }
  };

  // Modo simple: a QR order is handled like one taken at the counter. «Cobrar» approves, prints the
  // comanda and opens the cobro; «Cobrar después» approves and prints the comanda only.
  const handleSimpleApprove = async (order, { collect }) => {
    setBusyAction(true);
    try {
      const res = await posApi.approveOrder(order.id, { verifiedPayment: false });
      refreshAfterWrite(res?.order);
      triggerCue('action-success');
      const approved = res?.order || order;
      autoPrint(approved, 'comanda');
      if (collect) onOpenCollectFinish(approved);
      else notify('Comanda enviada', `${orderTitleText(approved)} queda por cobrar.`, 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error al aprobar', err.message, 'red');
    } finally {
      setBusyAction(false);
    }
  };

  // Without the kitchen screen the counter closes the order: paid → Entregado, unpaid → Listo (cobrar después).
  const handleFinish = async order => {
    setBusyAction(true);
    try {
      const res = await posApi.finishOrder(order.id);
      refreshAfterWrite(res?.order);
      triggerCue('action-success');
      const delivered = res?.order?.status === 'ENTREGADO';
      notify(
        delivered ? 'Pedido terminado' : 'Pedido listo',
        delivered ? `${order.code} quedó entregado.` : `${order.code} está listo. Cóbralo al entregarlo.`,
        'teal'
      );
      // Delivery leaves with its ticket, as with "Despachar + ticket".
      if (delivered && res?.order?.channel === 'DELIVERY') setPrintOrder({ ...res.order, printKind: 'boleta' });
    } catch (err) {
      triggerCue('error');
      notify('No se pudo terminar', err.message, 'red');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeliver = async order => {
    setBusyAction(true);
    try {
      const res = await posApi.deliverOrder(order.id);
      refreshAfterWrite(res?.order);
      triggerCue('action-success');
      notify('Pedido despachado', `${order.code} entregado (${res?.order?.boletaNum || 'Boleta emitida'}).`, 'teal');
      if (res?.order) setPrintOrder({ ...res.order, printKind: 'boleta' });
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
      const res = await posApi.cancelOrder(
        cancelConfirmOrder.id,
        cancelAfterApproval ? { wasPrepared: cancelWasPrepared === 'si' } : {}
      );
      refreshAfterWrite(res?.order);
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

  const handleConfirmUnpay = async () => {
    if (!unpayConfirmOrder) return;
    setBusyAction(true);
    try {
      const res = await posApi.unpayOrder(unpayConfirmOrder.id);
      refreshAfterWrite(res?.order);
      triggerCue('action-success');
      notify('Cobro anulado', `${orderTitleText(unpayConfirmOrder)} vuelve a Por cobrar.`, 'gray');
      setUnpayConfirmOrder(null);
    } catch (err) {
      triggerCue('error');
      notify('No se pudo anular el cobro', err.message, 'red');
    } finally {
      setBusyAction(false);
    }
  };

  // Modo simple: no kitchen states to filter by; «Del QR» only appears while a QR order waits.
  const statusOptions = !kitchenScreen
    ? [
        { label: `Por cobrar (${activeCount})`, value: 'ACTIVE' },
        ...(pendingCount > 0 ? [{ label: `Del QR (${pendingCount})`, value: 'POR_APROBAR' }] : []),
        { label: 'Cobrados', value: 'ENTREGADO' },
        { label: 'Cancelados', value: 'CANCELADO' },
        { label: `Todos (${sourceOrders.length})`, value: 'ALL' },
      ]
    : [
    { label: `Activos (${activeCount})`, value: 'ACTIVE' },
    { label: pendingCount > 0 ? `Por aprobar (${pendingCount})` : 'Por aprobar', value: 'POR_APROBAR' },
    { label: 'En preparación', value: 'EN_COCINA' },
    // Without the kitchen screen "Listos" are only orders finished but not yet paid: Activos covers them.
    ...(kitchenScreen ? [{ label: 'Listos', value: 'LISTO_CHEF' }] : []),
    { label: 'Entregados', value: 'ENTREGADO' },
    { label: 'Cancelados', value: 'CANCELADO' },
    { label: `Todos (${sourceOrders.length})`, value: 'ALL' },
  ];

  // A filter that the simple list no longer offers (e.g. «En preparación» saved before) falls back to Por cobrar.
  useEffect(() => {
    if (!statusOptions.some(o => o.value === statusFilter)) setStatusFilter('ACTIVE');
  }, [kitchenScreen, pendingCount, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const showList = !isMobileLayout || !mobileShowDetail;
  const showDetail = !isMobileLayout || mobileShowDetail;

  const delaySettings = (
    <Popover width={240} position="bottom-end" shadow="md" withinPortal>
      <Popover.Target>
        <ActionIcon variant="default" size={36} aria-label="Umbrales de demora">
          <IconClockCog size={18} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <Text size="sm" fw={700}>
            Indicador de demora
          </Text>
          <NumberInput
            label="Atención desde (min)"
            size="sm"
            min={1}
            max={600}
            value={delay.warn}
            onChange={v => setDelay(prev => normalizeDelayThresholds({ ...prev, warn: v }))}
          />
          <NumberInput
            label="Demora desde (min)"
            size="sm"
            min={2}
            max={600}
            value={delay.late}
            onChange={v => setDelay(prev => normalizeDelayThresholds({ ...prev, late: v }))}
          />
          <Button variant="subtle" size="xs" onClick={() => setDelay(DEFAULT_DELAY_THRESHOLDS)}>
            Restablecer ({DEFAULT_DELAY_THRESHOLDS.warn} / {DEFAULT_DELAY_THRESHOLDS.late} min)
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );

  const renderRow = order => {
    const prep = kitchenScreen ? orderPrepStatus(order) : orderSimpleStatus(order);
    const pay = orderPaymentSummary(order);
    const level = orderDelayLevel(order, nowMs, delay);
    const isSelected = activeOrder?.id === order.id;
    const dateInfo = formatOrderDateParts(order);
    const elapsed = level ? formatElapsedFromOrder(order, nowMs) : '';
    const itemNotes = (order.items || []).filter(it => it && it.note).map(it => it.note);
    const noteSnippet = order.note || itemNotes.join(' · ');
    const checked = selectedIds.has(order.id);
    return (
      <Box
        key={order.id}
        role="listitem"
        tabIndex={0}
        className="pos-order-row"
        data-delay={level || undefined}
        data-selected={selectMode ? (checked ? 'true' : undefined) : !isMobileLayout && isSelected ? 'true' : undefined}
        aria-current={!selectMode && !isMobileLayout && isSelected ? 'true' : undefined}
        aria-checked={selectMode ? checked : undefined}
        onClick={() => (selectMode ? toggleSelected(order.id) : openOrder(order.id))}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (selectMode) toggleSelected(order.id);
            else openOrder(order.id);
          }
        }}
      >
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
            {selectMode && (
              <Checkbox
                checked={checked}
                onChange={() => toggleSelected(order.id)}
                onClick={e => e.stopPropagation()}
                aria-label={`Seleccionar ${order.code}`}
              />
            )}
            <Text size="sm" fw={700} truncate>
              {orderTitleText(order)}
            </Text>
          </Group>
          <Text size="sm" fw={800} className="pos-num" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
            {money(order.total)}
          </Text>
        </Group>
        <Group gap={8} wrap="nowrap" mt={4} className="pos-order-row-meta">
          {level ? (
            <DelayTag level={level}>{elapsed}</DelayTag>
          ) : (
            <Text size="xs" c="dimmed" className="pos-num" style={{ flexShrink: 0 }}>
              {dateInfo.date} {dateInfo.time}
            </Text>
          )}
          <Text size="xs" fw={600} c={toneText(prep.tone)} truncate>
            {prep.label}
          </Text>
          {(pay.paid || pay.pending > 0) && (
            <Text size="xs" c={pay.paid ? 'teal.7' : 'dimmed'} ml="auto" style={{ flexShrink: 0 }}>
              {pay.paid ? 'Pagado' : 'Por cobrar'}
            </Text>
          )}
        </Group>
        {noteSnippet && (
          <Group gap={4} wrap="nowrap" mt={2} title={noteSnippet}>
            <IconNote size={12} style={{ flexShrink: 0 }} color="var(--mantine-color-dimmed)" aria-hidden="true" />
            <Text size="xs" c="dimmed" truncate>
              {noteSnippet}
            </Text>
          </Group>
        )}
      </Box>
    );
  };

  const renderDetail = order => {
    const prep = kitchenScreen ? orderPrepStatus(order) : orderSimpleStatus(order);
    const pay = orderPaymentSummary(order);
    const policy = orderActionPolicy(order);
    const level = orderDelayLevel(order, nowMs, delay);
    const split = orderStationSplit(order);
    const multiStation = orderStations(order).length > 1;
    const isDel = order.channel === 'DELIVERY';
    const mapsUrl = isDel ? extractMapsUrl(order.address) : '';
    const cleanAddr = isDel ? stripMapsUrl(order.address) || order.address : '';
    const dateInfo = formatOrderDateParts(order);
    const elapsed = formatElapsedFromOrder(order, nowMs);
    const finished = !ACTIVE_ORDER_STATUSES.includes(order.status);
    const voided = ['CANCELADO', 'RECHAZADO'].includes(order.status);
    const canCollect =
      !isDel && !pay.paid && !order.paymentRef && ['POR_APROBAR', 'EN_COCINA'].includes(order.status);

    // The comanda goes to Cocina/Barra (no prices); the ticket de consumo is the customer's document.
    const printComanda = () => setPrintOrder({ ...order, printKind: 'comanda' });
    // Viewing the ticket never charges. In modo simple only its print buttons do, after confirming
    // (PrintOrderModal → chargeForTicket).
    const printTicket = () => setPrintOrder({ ...order, printKind: 'boleta' });

    let primary = null;
    let secondary = null;
    if (!kitchenScreen && order.status === 'EN_COCINA') {
      // Modo simple: one button charges and closes the order; the comanda can be printed again.
      // «Terminar sin cobrar» stays in the ⋯ menu.
      if (canCollect) {
        primary = (
          <Button color="teal" h={44} leftSection={<IconCash size={18} />} onClick={() => onOpenCollectFinish(order)}>
            Cobrar {money(order.total)}
          </Button>
        );
        secondary = (
          <Button variant="default" h={44} className="pos-od-secondary" leftSection={<IconChefHat size={18} />} onClick={printComanda}>
            Reimprimir comanda
          </Button>
        );
      } else {
        primary = (
          <Button color="teal" h={44} loading={busyAction} leftSection={<IconCheck size={18} />} onClick={() => handleFinish(order)}>
            {isDel && pay.paid ? 'Terminar + ticket' : 'Terminar'}
          </Button>
        );
      }
    } else if (order.status === 'POR_APROBAR' && isDel) {
      primary = (
        <Button color="teal" h={44} leftSection={<IconCheck size={18} />} onClick={() => onOpenDeliveryVerify(order)}>
          Confirmar pago
        </Button>
      );
    } else if (order.status === 'POR_APROBAR' && !kitchenScreen) {
      primary = (
        <Button color="teal" h={44} loading={busyAction} leftSection={<IconCash size={18} />} onClick={() => handleSimpleApprove(order, { collect: true })}>
          Cobrar {money(order.total)}
        </Button>
      );
      secondary = (
        <Button variant="default" h={44} className="pos-od-secondary" loading={busyAction} leftSection={<IconClock size={18} />} onClick={() => handleSimpleApprove(order, { collect: false })}>
          Cobrar después
        </Button>
      );
    } else if (order.status === 'POR_APROBAR') {
      primary = (
        <Button h={44} loading={busyAction} leftSection={<IconPrinter size={18} />} onClick={() => handleApproveMesaOrRecojo(order)}>
          {kitchenScreen ? 'Aprobar e imprimir' : 'Proceder e imprimir'}
        </Button>
      );
    } else if (order.status === 'LISTO_CHEF' && !pay.paid) {
      primary = (
        <Button color="teal" h={44} leftSection={<IconCash size={18} />} onClick={() => onOpenCollect(order)}>
          Cobrar y entregar
        </Button>
      );
    } else if (order.status === 'LISTO_CHEF') {
      primary = (
        <Button color="teal" h={44} loading={busyAction} leftSection={<IconCheck size={18} />} onClick={() => handleDeliver(order)}>
          Despachar + ticket
        </Button>
      );
    } else if (order.status === 'EN_COCINA' && canCollect) {
      primary = (
        <Button color="teal" h={44} leftSection={<IconCash size={18} />} onClick={() => onOpenCollect(order)}>
          Cobrar en caja
        </Button>
      );
    } else if (pay.paid && !voided) {
      primary = (
        <Button h={44} leftSection={<IconReceipt size={18} />} onClick={printTicket}>
          Ver ticket {order.boletaNum || ''}
        </Button>
      );
    }

    return (
      <>
        <Box className="pos-order-detail-body" key={order.id}>
          <Group justify="space-between" align="flex-start" wrap="nowrap" gap="md" className="pos-od-section">
            <Box style={{ minWidth: 0 }}>
              <Text size="xs" c="dimmed" truncate>
                {orderOriginText(order)} · {finished || !elapsed ? `${dateInfo.date} ${dateInfo.time}` : `hace ${elapsed}`}
              </Text>
              <Title order={2} fz={20} fw={800} lh={1.2} mt={2} lineClamp={2}>
                {order.customer}
              </Title>
              <Group gap={6} mt={6} wrap="nowrap">
                {pay.paid ? (
                  <IconCircleCheck size={16} color="var(--mantine-color-teal-7)" aria-hidden="true" />
                ) : (
                  <IconCircleDashed size={16} color="var(--mantine-color-dimmed)" aria-hidden="true" />
                )}
                <Text size="sm" fw={600} c={pay.paid ? 'teal.7' : 'dimmed'}>
                  {pay.label}
                </Text>
              </Group>
            </Box>
            <Box ta="right" style={{ flexShrink: 0 }}>
              <Text size="xs" c="dimmed">
                Total del pedido
              </Text>
              <Text fz={24} fw={800} lh={1.15} className="pos-num" style={{ whiteSpace: 'nowrap' }}>
                {money(order.total)}
              </Text>
              <Group gap={6} justify="flex-end" mt={4} wrap="nowrap">
                {level && level !== 'ok' && <DelayTag level={level}>{elapsed}</DelayTag>}
                <Text size="sm" fw={700} c={toneText(prep.tone)}>
                  {prep.label}
                </Text>
              </Group>
            </Box>
          </Group>

          <Text size="xs" c="dimmed" className="pos-od-meta">
            <span className="pos-mono">{order.code}</span>
            {!finished ? ` · ${dateInfo.time}` : ''}
            {order.boletaNum ? ` · Ticket ${order.boletaNum}` : ''}
            {kitchenScreen && split.length > 0 && ` · ${split.map(s => `${s.label} ${s.ready ? 'lista' : 'en preparación'}`).join(' · ')}`}
          </Text>

          {(order.phone || cleanAddr || order.note) && (
            <Stack gap={6} className="pos-od-section">
              {order.phone && <KvRow label="Teléfono">{order.phone}</KvRow>}
              {cleanAddr && (
                <Box>
                  <Text size="sm" c="dimmed">
                    Entrega
                  </Text>
                  <Text size="sm">{cleanAddr}</Text>
                  {mapsUrl && (
                    <Anchor href={mapsUrl} target="_blank" rel="noopener noreferrer" size="sm" fw={600} className="pos-od-link">
                      <IconMapPin size={14} aria-hidden="true" />
                      Abrir en Google Maps
                    </Anchor>
                  )}
                </Box>
              )}
              {order.note && (
                <Text size="sm" className="pos-od-note">
                  <strong>Nota del pedido:</strong> {order.note}
                </Text>
              )}
            </Stack>
          )}

          <Box className="pos-od-section">
            <Text className="pos-od-label">Productos</Text>
            <Box role="list" aria-label="Productos del pedido">
              {(order.items || []).map((it, idx) => {
                const extras = (it.extras || []).map(e => e.name || e);
                const detail = [
                  it.flavors?.length ? formatWingFlavors(it.flavors) : '',
                  extras.length ? `+ ${extras.join(', ')}` : '',
                  multiStation && it.station && it.station !== 'SERVICIO' ? (it.station === 'BARRA' ? 'Barra' : 'Cocina') : '',
                ].filter(Boolean);
                return (
                  <Group key={`${it.menuId}-${idx}`} role="listitem" className="pos-od-line" wrap="nowrap" align="flex-start" gap="sm">
                    <span className="pos-od-qty pos-num">{it.qty}×</span>
                    <Box style={{ flex: 1, minWidth: 0 }}>
                      <Text size="sm" fw={700} lh={1.3}>
                        {it.name}
                        {it.takeaway && (
                          <Badge component="span" color="teal" variant="light" size="sm" ml={6}>
                            Para llevar
                          </Badge>
                        )}
                      </Text>
                      {detail.length > 0 && (
                        <Text size="xs" c="dimmed" lh={1.35}>
                          {detail.join(' · ')}
                        </Text>
                      )}
                      {it.note && (
                        <Text size="xs" lh={1.35} className="pos-od-note">
                          {it.note}
                        </Text>
                      )}
                    </Box>
                    <Text size="sm" fw={700} className="pos-num" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {money((Number(it.qty) || 0) * (Number(it.unitPrice) || 0))}
                    </Text>
                  </Group>
                );
              })}
            </Box>
          </Box>

          {/* Unpaid counter orders already say "Por cobrar" and the total in the header: no empty payment block. */}
          {!voided && (pay.paid || isDel || order.paymentRef || pay.paidAmount > 0) && (
            <Box className="pos-od-section pos-od-pay">
              <Text className="pos-od-label">Pago</Text>
              <KvRow label="Método de pago" fw={500}>
                {pay.paid || isDel ? pay.method || '—' : 'Pendiente'}
              </KvRow>
              {order.paymentRef && (
                <KvRow label="Operación" fw={500}>
                  <span className="pos-mono">{order.paymentRef}</span>
                </KvRow>
              )}
              <KvRow label="Importe pagado">{money(pay.paidAmount)}</KvRow>
              {pay.cashReceived !== null && <KvRow label="Efectivo recibido">{money(pay.cashReceived)}</KvRow>}
              {pay.cashChange !== null && <KvRow label="Vuelto">{money(pay.cashChange)}</KvRow>}
              <KvRow label="Saldo pendiente" c={pay.pending > 0 ? 'orange.8' : 'teal.7'} fw={700}>
                {money(pay.pending)}
              </KvRow>
            </Box>
          )}
        </Box>

        <Group
          justify="space-between"
          wrap="nowrap"
          gap="xs"
          className={`pos-order-detail-foot${isMobileLayout ? ' pos-detail-actions-sticky' : ''}`}
        >
          <Group gap="xs" wrap="nowrap">
            {!voided && (
              <Menu position="top-start" shadow="md" width={250} withinPortal>
                <Menu.Target>
                  <ActionIcon variant="default" size={44} aria-label="Más acciones del pedido">
                    <IconDots size={20} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>Imprimir</Menu.Label>
                  <Menu.Item leftSection={<IconChefHat size={16} />} onClick={printComanda}>
                    Comanda de preparación
                  </Menu.Item>
                  <Menu.Item leftSection={<IconReceipt size={16} />} onClick={printTicket}>
                    Ticket de consumo
                  </Menu.Item>
                  {!kitchenScreen && order.status === 'EN_COCINA' && canCollect && (
                    <>
                      <Menu.Divider />
                      <Menu.Item leftSection={<IconCheck size={16} />} onClick={() => handleFinish(order)}>
                        Terminar sin cobrar
                      </Menu.Item>
                    </>
                  )}
                  {!viewingHistory && pay.paid && order.boletaNum && !isDel && !voided && (
                    <>
                      <Menu.Divider />
                      <Menu.Item color="red" leftSection={<IconArrowBackUp size={16} />} onClick={() => setUnpayConfirmOrder(order)}>
                        Anular cobro
                      </Menu.Item>
                    </>
                  )}
                  {policy.canEdit && (
                    <>
                      <Menu.Divider />
                      <Menu.Label>Pedido</Menu.Label>
                      <Menu.Item leftSection={<IconPencil size={16} />} onClick={() => onOpenEdit(order)}>
                        {policy.editLimited ? 'Editar nota o para llevar' : 'Editar pedido'}
                      </Menu.Item>
                      {policy.canCancel && (
                        <Menu.Item
                          color="red"
                          leftSection={<IconX size={16} />}
                          onClick={() => {
                            setCancelWasPrepared('no');
                            setCancelConfirmOrder(order);
                          }}
                        >
                          Cancelar pedido
                        </Menu.Item>
                      )}
                      {policy.cancelBlocked && (
                        <Menu.Item disabled leftSection={<IconX size={16} />}>
                          Cancelar: ya está pagado
                        </Menu.Item>
                      )}
                    </>
                  )}
                </Menu.Dropdown>
              </Menu>
            )}
            {kitchenScreen && order.status === 'EN_COCINA' && (
              <Button variant="default" h={44} className="pos-od-secondary" leftSection={<IconChefHat size={18} />} onClick={printComanda}>
                Comanda
              </Button>
            )}
            {secondary}
            {kitchenScreen && canCollect && order.status === 'POR_APROBAR' && (
              <Button variant="default" h={44} leftSection={<IconCash size={18} />} onClick={() => onOpenCollect(order)}>
                Cobrar en caja
              </Button>
            )}
          </Group>
          {primary}
        </Group>
      </>
    );
  };

  return (
    <Box className="pos-orders" data-view={isMobileLayout ? (mobileShowDetail ? 'detail' : 'list') : 'split'}>
      {showList && (
        <Box className="pos-orders-head">
          <ModuleHeader
            title="Pedidos"
            actions={
              <Button visibleFrom="sm" size="sm" leftSection={<IconPlus size={16} />} onClick={() => navigate('nuevo-pedido')}>
                Nuevo pedido
              </Button>
            }
          />
          <Group gap="xs" wrap="nowrap" mt="sm" className="pos-orders-toolbar">
            <SegmentedControl visibleFrom="lg" value={statusFilter} onChange={setStatusFilter} data={statusOptions} />
            <Select
              hiddenFrom="lg"
              w={{ base: 150, sm: 200 }}
              style={{ flexShrink: 0 }}
              aria-label="Filtrar pedidos por estado"
              value={statusFilter}
              onChange={v => v && setStatusFilter(v)}
              data={statusOptions}
              allowDeselect={false}
            />
            <TextInput
              type="date"
              aria-label="Día de los pedidos"
              title="Día de los pedidos"
              w={150}
              style={{ flexShrink: 0 }}
              value={viewDate || today}
              max={today || undefined}
              onChange={e => {
                setViewDate(e.currentTarget.value === today ? '' : e.currentTarget.value);
                exitSelectMode();
              }}
            />
            <TextInput
              leftSection={<IconSearch size={16} />}
              placeholder="Cliente, código o mesa"
              aria-label="Buscar pedidos"
              value={search}
              onChange={e => setSearch(e.currentTarget.value)}
              style={{ flex: 1, minWidth: 0 }}
              maw={{ lg: 300 }}
              ml={{ lg: 'auto' }}
            />
          </Group>
        </Box>
      )}

      {viewingHistory && (
        <Text size="sm" c="dimmed" px={{ base: 'sm', sm: 0 }} mb="xs">
          {loadingHistory ? 'Cargando pedidos…' : `Viendo los pedidos del ${viewDate}. `}
          <Anchor component="button" type="button" size="sm" onClick={() => { setViewDate(''); exitSelectMode(); }}>
            Volver a hoy
          </Anchor>
        </Text>
      )}

      {filtered.length === 0 ? (
        <Card p="xl">
          <EmptyState
            icon={IconClipboardList}
            title="No hay pedidos"
            description={sourceOrders.length === 0 ? '' : 'Sin resultados para este filtro.'}
            action={
              sourceOrders.length === 0 ? (
                <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => navigate('nuevo-pedido')}>
                  Nuevo pedido
                </Button>
              ) : null
            }
          />
        </Card>
      ) : (
        <Box className="pos-orders-split">
          {showList && (
            <Box component="section" className="pos-orders-list" aria-label="Listado de pedidos">
              <Group justify="space-between" wrap="nowrap" gap="xs" className="pos-orders-list-head">
                <Text size="xs" c="dimmed" fw={600} className="pos-orders-count" style={{ whiteSpace: 'nowrap' }}>
                  {selectMode
                    ? `${selectedIds.size} de ${filtered.length} seleccionados`
                    : `${filtered.length} ${filtered.length === 1 ? 'pedido' : 'pedidos'}`}
                </Text>
                {selectMode ? (
                  <Group gap={6} wrap="nowrap">
                    <Button
                      size="xs"
                      variant="default"
                      onClick={() =>
                        setSelectedIds(
                          selectedIds.size === filtered.length ? new Set() : new Set(filtered.map(o => o.id))
                        )
                      }
                    >
                      {selectedIds.size === filtered.length ? 'Ninguno' : 'Todos'}
                    </Button>
                    <Button
                      size="xs"
                      color="red"
                      leftSection={<IconTrash size={14} />}
                      disabled={selectedIds.size === 0}
                      onClick={() => setDeleteOpen(true)}
                    >
                      Eliminar
                    </Button>
                    <ActionIcon variant="default" size={30} aria-label="Salir de la selección" onClick={exitSelectMode}>
                      <IconX size={16} />
                    </ActionIcon>
                  </Group>
                ) : (
                <Group gap={6} wrap="nowrap">
                  <Button size="sm" variant="default" leftSection={<IconTrash size={14} />} onClick={() => setSelectMode(true)}>
                    Limpiar
                  </Button>
                  {/* Modo simple keeps the list short: no sort or delay settings to think about. */}
                  {kitchenScreen && (
                    <>
                  <Select
                    size="sm"
                    w={150}
                    aria-label="Ordenar pedidos"
                    leftSection={<IconArrowsSort size={14} />}
                    value={sortMode}
                    onChange={v => v && setSortMode(v)}
                    data={ORDER_SORT_OPTIONS}
                    allowDeselect={false}
                  />
                  {delaySettings}
                    </>
                  )}
                </Group>
                )}
              </Group>
              <Box role="list" aria-label="Pedidos" className="pos-orders-list-scroll">
                {filtered.map(renderRow)}
              </Box>
            </Box>
          )}

          {showDetail && (
            <Box component="section" className="pos-order-detail" aria-label="Detalle del pedido">
              {isMobileLayout && (
                <Button
                  variant="subtle"
                  color="gray"
                  size="sm"
                  h={44}
                  className="pos-order-detail-back"
                  leftSection={<IconArrowLeft size={16} />}
                  onClick={() => setMobileShowDetail(false)}
                >
                  Volver a pedidos
                </Button>
              )}
              {activeOrder ? renderDetail(activeOrder) : <EmptyState icon={IconClipboardList} title="Selecciona un pedido" />}
            </Box>
          )}
        </Box>
      )}

      <Modal
        opened={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Eliminar ${selectedOrders.length} ${selectedOrders.length === 1 ? 'pedido' : 'pedidos'}`}
        size="md"
      >
        <Stack gap="md">
          <Text size="sm">
            Usa esto solo para pedidos de prueba o duplicados. Se borran del sistema y de los reportes; queda un registro
            interno con el motivo.
          </Text>
          <Box mah={220} style={{ overflowY: 'auto' }}>
            {selectedOrders.map(o => (
              <Group key={o.id} justify="space-between" wrap="nowrap" gap="xs" py={4}>
                <Text size="sm" truncate>
                  <Text span className="pos-mono" size="xs" c="dimmed">
                    {o.code}
                  </Text>{' '}
                  {o.customer}
                </Text>
                <Text size="sm" fw={700} className="pos-num" style={{ whiteSpace: 'nowrap' }}>
                  {money(o.total)}
                  {o.paymentStatus === 'PAGADO' || o.boletaNum ? ' · pagado' : ''}
                </Text>
              </Group>
            ))}
          </Box>
          {selectedPaid.length > 0 && (
            <Text size="sm" c="orange.8" fw={600}>
              {selectedPaid.length} {selectedPaid.length === 1 ? 'está pagado' : 'están pagados'}: se quitan{' '}
              {money(selectedPaidTotal)} de la caja de su día y sus tickets. Si ese dinero sí está en la gaveta, no los
              elimines.
            </Text>
          )}
          <Text size="xs" c="dimmed">
            Los insumos que se descontaron al aprobarlos vuelven al stock.
          </Text>
          <TextInput
            label="Motivo"
            value={deleteReason}
            onChange={e => setDeleteReason(e.currentTarget.value)}
            maxLength={140}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Volver
            </Button>
            <Button
              color="red"
              loading={deleting}
              disabled={deleteReason.trim().length < 3}
              leftSection={<IconTrash size={16} />}
              onClick={handleDelete}
            >
              Eliminar definitivamente
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={Boolean(cancelConfirmOrder)}
        onClose={() => setCancelConfirmOrder(null)}
        title={`Cancelar pedido · ${cancelConfirmOrder?.code || ''}`}
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm">
            Se cancela el pedido de <strong>{cancelConfirmOrder?.customer}</strong>.
          </Text>
          {cancelAfterApproval && (
            <Stack gap={6}>
              <Text size="sm" fw={600}>
                ¿La comida ya se preparó?
              </Text>
              <SegmentedControl
                fullWidth
                value={cancelWasPrepared}
                onChange={setCancelWasPrepared}
                data={[
                  { value: 'no', label: 'No, devolver insumos' },
                  { value: 'si', label: 'Sí, registrar merma' },
                ]}
              />
              <Text size="xs" c="dimmed">
                {cancelWasPrepared === 'si'
                  ? 'Los insumos quedan descontados y se anotan como merma en el Kardex.'
                  : 'Los insumos descontados al aprobar vuelven al stock.'}
              </Text>
            </Stack>
          )}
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

      <Modal
        opened={Boolean(unpayConfirmOrder)}
        onClose={() => setUnpayConfirmOrder(null)}
        title={`Anular cobro · ${unpayConfirmOrder ? orderTitleText(unpayConfirmOrder) : ''}`}
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm">
            Se quita la venta de {money(unpayConfirmOrder?.total)} ({unpayConfirmOrder?.paymentMethod}) de la caja de hoy y su
            ticket {unpayConfirmOrder?.boletaNum}. El pedido vuelve a <strong>Por cobrar</strong>.
          </Text>
          <Text size="xs" c="dimmed">
            Úsalo solo si el cobro se registró por error. Si el cliente sí pagó, no lo anules.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setUnpayConfirmOrder(null)} disabled={busyAction}>
              Volver
            </Button>
            <Button color="red" loading={busyAction} onClick={handleConfirmUnpay}>
              Anular cobro
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Box>
  );
}
