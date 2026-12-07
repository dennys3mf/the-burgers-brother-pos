import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart, DonutChart } from '@mantine/charts';
import {
  Badge,
  Box,
  Button,
  Card,
  Collapse,
  Grid,
  Group,
  Modal,
  NumberInput,
  Paper,
  Progress,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  useComputedColorScheme,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconCash,
  IconChartBar,
  IconChevronDown,
  IconCoins,
  IconDeviceMobile,
  IconDownload,
  IconMinus,
  IconPrinter,
  IconReceipt,
  IconSearch,
  IconWallet,
} from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { money } from '../../../public/pos/views.js';
import { computeReportInsights } from '../../../public/pos/report-charts.js';
import { paymentMethodsFor } from '../../../public/order-pricing.js';
import { EmptyState, KpiStatCard, ModuleHeader, ToolbarCard } from '../components/PosUi.jsx';


function PendingReviewCard({ orders, shiftOpen }) {
  const { syncNow, notify, triggerCue } = usePos();
  const [payOrder, setPayOrder] = useState(null);
  const [voidOrder, setVoidOrder] = useState(null);
  const [method, setMethod] = useState('Efectivo');
  const [busy, setBusy] = useState(false);
  // Previous days start folded so today's register stays first (pedido del usuario 2026-12-07).
  const [expanded, setExpanded] = useState(false);

  if (!orders.length) return null;
  const pendingTotal = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  const resolve = async (order, payload, successTitle) => {
    setBusy(true);
    try {
      await posApi.reviewOrder(order.id, payload);
      await syncNow({ force: true });
      triggerCue('action-success');
      notify(successTitle, order.code, 'teal');
      setPayOrder(null);
      setVoidOrder(null);
    } catch (err) {
      triggerCue('error');
      notify('No se pudo guardar la revisión', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card p="md" className="pos-kpi-card pos-past-days-card" data-tone="warning">
      <Group
        justify="space-between"
        wrap="nowrap"
        gap="sm"
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        style={{ cursor: 'pointer' }}
        onClick={() => setExpanded(v => !v)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded(v => !v);
          }
        }}
      >
        <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
          <ThemeIcon color="orange" variant="light" size={28}>
            <IconAlertTriangle size={16} />
          </ThemeIcon>
          <Box style={{ minWidth: 0 }}>
            <Title order={5}>Días anteriores · sin cobrar ({orders.length})</Title>
            <Text size="xs" c="dimmed">
              {money(pendingTotal)} · no suman en la caja de hoy
            </Text>
          </Box>
        </Group>
        <Button
          variant="subtle"
          color="gray"
          size="xs"
          rightSection={
            <IconChevronDown size={14} style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
          }
          tabIndex={-1}
        >
          {expanded ? 'Ocultar' : 'Ver'}
        </Button>
      </Group>
      <Collapse in={expanded}>
      <Text size="sm" c="dimmed" mb="sm" mt="sm">
        Quedaron sin cobro registrado al cierre de medianoche. Si el cliente pagó, regístralo en la caja de hoy; si no,
        confirma la anulación.
      </Text>
      <Table.ScrollContainer minWidth={520}>
        <Table verticalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Pedido</Table.Th>
              <Table.Th>Día</Table.Th>
              <Table.Th ta="right">Total</Table.Th>
              <Table.Th ta="right">Acción</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {orders.map(order => (
              <Table.Tr key={order.id}>
                <Table.Td>
                  <Text size="sm" fw={700}>{order.customer || 'Cliente'}</Text>
                  <Text size="xs" c="dimmed" className="pos-mono">
                    {order.code} · {order.table && order.table !== '-' ? order.table : order.channel}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Text size="xs" className="pos-num">{order.businessDate}</Text>
                </Table.Td>
                <Table.Td ta="right">
                  <Text size="sm" fw={800} className="pos-num">{money(order.total)}</Text>
                </Table.Td>
                <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                  <Group gap={6} justify="flex-end" wrap="nowrap">
                    <Button
                      size="xs"
                      color="teal"
                      disabled={!shiftOpen}
                      title={shiftOpen ? undefined : 'Abre la caja de hoy para registrar el cobro'}
                      onClick={() => {
                        setMethod('Efectivo');
                        setPayOrder(order);
                      }}
                    >
                      Cobrar
                    </Button>
                    <Button size="xs" variant="default" onClick={() => setVoidOrder(order)}>
                      No se cobró
                    </Button>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {!shiftOpen && (
        <Text size="xs" c="dimmed" mt="xs">
          Abre la caja de hoy para registrar cobros tardíos.
        </Text>
      )}
      </Collapse>

      <Modal opened={Boolean(payOrder)} onClose={() => setPayOrder(null)} title={`Cobro tardío · ${payOrder?.code || ''}`} size="sm">
        <Stack gap="md">
          <Text size="sm">
            Se registra {money(payOrder?.total)} en la caja de <strong>hoy</strong> y se emite el ticket de consumo.
          </Text>
          <SegmentedControl fullWidth value={method} onChange={setMethod} data={paymentMethodsFor(payOrder)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setPayOrder(null)} disabled={busy}>
              Volver
            </Button>
            <Button
              color="teal"
              loading={busy}
              onClick={() => resolve(payOrder, { resolution: 'pay', paymentMethod: method }, 'Cobro registrado')}
            >
              Registrar cobro
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal opened={Boolean(voidOrder)} onClose={() => setVoidOrder(null)} title={`Confirmar anulación · ${voidOrder?.code || ''}`} size="sm">
        <Stack gap="md">
          <Text size="sm">
            El pedido de <strong>{voidOrder?.customer}</strong> queda anulado y sale de esta lista.
            {voidOrder?.approvedAt ? ' Los insumos ya se descontaron al aprobarlo.' : ''}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setVoidOrder(null)} disabled={busy}>
              Volver
            </Button>
            <Button color="red" loading={busy} onClick={() => resolve(voidOrder, { resolution: 'void' }, 'Anulación confirmada')}>
              Confirmar anulación
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Card>
  );
}

export function CajaView() {
  const { state, activeShift, lastClosedShift, businessStatus, syncNow, setPrintOrder, notify, triggerCue } = usePos();
  const isDark = useComputedColorScheme('dark', { getInitialValueInEffect: true }) === 'dark';
  const [subTab, setSubTab] = useState('actual');
  const [openingInput, setOpeningInput] = useState(() => Number(activeShift?.opening ?? state.caja?.opening ?? 150));

  useEffect(() => {
    setOpeningInput(Number(activeShift?.opening ?? state.caja?.opening ?? 150));
  }, [activeShift?.opening, state.caja?.opening]);

  const [expModal, setExpModal] = useState(false);
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState(0);

  const [closeModal, setCloseModal] = useState(false);
  const [countedCash, setCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  const [boletaSearch, setBoletaSearch] = useState('');

  const [period, setPeriod] = useState('day');
  const [reportDate, setReportDate] = useState(() => businessStatus.businessDate || '');
  const [reportData, setReportData] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!reportDate && businessStatus.businessDate) setReportDate(businessStatus.businessDate);
  }, [businessStatus.businessDate, reportDate]);

  const loadReport = useCallback(
    async (p = period, d = reportDate) => {
      setLoadingReport(true);
      try {
        const res = await posApi.getReport({ period: p, date: d });
        if (res) setReportData(res);
      } catch (err) {
        notify('Error al cargar reporte', err.message, 'red');
      } finally {
        setLoadingReport(false);
      }
    },
    [period, reportDate, notify]
  );

  useEffect(() => {
    if (subTab === 'reportes' && !reportData && !loadingReport) {
      loadReport(period, reportDate);
    }
  }, [subTab, reportData, loadingReport, loadReport, period, reportDate]);

  const movements = activeShift?.movements || state.caja?.movements || [];
  let cashIn = 0;
  let digitalIn = 0;
  let expOut = 0;
  movements.forEach(m => {
    if (m.type === 'EGRESO') expOut += Math.abs(m.amount);
    else if (m.type === 'VENTA') {
      if (m.method === 'Efectivo') cashIn += m.amount;
      else digitalIn += m.amount;
    }
  });
  const opening = Number(activeShift?.opening ?? state.caja?.opening ?? 0);
  const expectedCash = opening + cashIn - expOut;

  const closedToday = !activeShift && lastClosedShift && lastClosedShift.businessDate === businessStatus.businessDate;

  const handleOpenShift = async () => {
    setBusy(true);
    try {
      await posApi.openShift(Number(openingInput) || 0);
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Caja actualizada', activeShift ? 'Dinero inicial actualizado.' : 'Caja abierta para hoy.', 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error en caja', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const handleReopenShift = async () => {
    setBusy(true);
    try {
      await posApi.reopenShift();
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Caja reabierta', 'La caja de hoy vuelve a estar abierta.', 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const cartaMode = businessStatus.cartaMode || 'auto';
  const cartaOpen = Boolean(businessStatus.acceptingOrders);

  const handleCartaMode = async mode => {
    setBusy(true);
    try {
      await posApi.setCartaMode(mode);
      await syncNow({ force: true });
      triggerCue('action-success');
      notify(
        'Carta digital',
        mode === 'open'
          ? 'Carta abierta: los clientes ya pueden pedir.'
          : mode === 'closed'
          ? 'Carta cerrada: no entran pedidos de clientes.'
          : 'La carta vuelve a su horario automático.',
        'brandGold'
      );
    } catch (err) {
      triggerCue('error');
      notify('Error', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const handleAddExpense = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await posApi.addExpense({ desc: expDesc.trim(), amount: Number(expAmount) || 0 });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Gasto registrado', `Se descontó ${money(Number(expAmount) || 0)} de caja.`, 'teal');
      setExpModal(false);
      setExpDesc('');
      setExpAmount(0);
    } catch (err) {
      triggerCue('error');
      notify('No se pudo registrar', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await posApi.closeShift({
        countedCash: countedCash === '' ? null : Number(countedCash),
        notes: closeNotes.trim(),
      });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Caja cerrada', 'Se guardó el corte del día.', 'teal');
      setCloseModal(false);
      setCountedCash('');
      setCloseNotes('');
      setReportData(null);
    } catch (err) {
      triggerCue('error');
      notify('Error al cerrar caja', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const filteredBoletas = useMemo(() => {
    const q = boletaSearch.trim().toLocaleLowerCase('es');
    return (state.boletas || []).filter(
      b => !q || [b.boletaNum, b.code, b.customer, b.paymentMethod].some(v => String(v || '').toLocaleLowerCase('es').includes(q))
    );
  }, [state.boletas, boletaSearch]);

  const openBoletaPreview = boleta => {
    const matched =
      (state.orders || []).find(o => o.id === boleta.orderId) ||
      reportData?.orders?.find(o => o.id === boleta.orderId) || {
        id: boleta.orderId,
        code: boleta.code,
        boletaNum: boleta.boletaNum,
        customer: boleta.customer,
        paymentMethod: boleta.paymentMethod,
        paymentStatus: 'PAGADO',
        total: boleta.total,
        createdAt: boleta.date,
        channel: 'MESA',
        table: 'Mesa',
        items: [],
      };
    setPrintOrder(matched);
  };

  const exportReportCsv = () => {
    if (!reportData) return;
    const { range, shifts = [], months = [] } = reportData;
    const rows =
      range.period === 'year'
        ? [['Mes', 'Jornadas', 'Efectivo', 'Digital', 'Egresos', 'Total'], ...months.map(m => [m.month, m.openDays, m.cashSales, m.digitalSales, m.expensesTotal, m.totalSales])]
        : [['Fecha', 'Estado', 'Efectivo', 'Digital', 'Egresos', 'Total'], ...shifts.map(s => [s.businessDate, s.status, s.cashSales, s.digitalSales, s.expensesTotal, (s.cashSales || 0) + (s.digitalSales || 0)])];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `reporte-${range.period}-${range.startDate}.csv`;
    a.click();
  };

  const reportInsights = useMemo(() => (reportData ? computeReportInsights(reportData) : null), [reportData]);

  const donutMethodsData = useMemo(
    () =>
      (reportInsights?.methodSlices || []).map(s => ({
        name: s.label,
        value: s.amount,
        color: s.key === 'Efectivo' ? 'teal.6' : s.key === 'Yape' ? 'grape.6' : s.key === 'Plin' ? 'cyan.6' : s.key === 'Rappi' ? 'pink.6' : 'orange.6',
      })),
    [reportInsights]
  );

  const donutChannelsData = useMemo(
    () =>
      (reportInsights?.channelSlices || []).map(s => ({
        name: `${s.label} (${s.count})`,
        value: s.amount,
        color: s.key === 'MESA' ? (isDark ? 'brandGold.4' : 'brandGold.6') : s.key === 'DELIVERY' ? 'teal.6' : s.key === 'RAPPI' ? 'pink.6' : 'orange.6',
      })),
    [reportInsights, isDark]
  );

  const barData = useMemo(() => {
    if (!reportInsights) return [];
    if (period === 'day') {
      return reportInsights.hourlyBars.map(b => ({ Hora: b.label, Ventas: b.total }));
    }
    return reportInsights.timelineBars.map(b => ({ Periodo: b.label, Ventas: b.sales, Gastos: b.expenses }));
  }, [reportInsights, period]);

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Caja"
        subtitle="Efectivo del turno, tickets de consumo y reportes"
        helpTitle="¿Cómo usar Caja?"
        helpText={
          <>
            <strong>1.</strong> Al empezar el día, cuenta el dinero en gaveta, escríbelo abajo y pulsa{' '}
            <strong>Abrir caja</strong>. · <strong>2.</strong> Cada cobro se suma solo. · <strong>3.</strong> Si sacas
            dinero (compras o pasaje), usa <strong>Registrar gasto / salida</strong>.
          </>
        }
      />

      <Tabs value={subTab} onChange={v => v && setSubTab(v)}>
        <Tabs.List className="pos-scroll-tabs">
          <Tabs.Tab value="actual" leftSection={<IconWallet size={16} />}>
            Caja actual
          </Tabs.Tab>
          <Tabs.Tab value="boletas" leftSection={<IconReceipt size={16} />}>
            Tickets de consumo ({filteredBoletas.length})
          </Tabs.Tab>
          <Tabs.Tab value="reportes" leftSection={<IconChartBar size={16} />}>
            Reportes y gráficos
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="actual" pt="md">
          <Stack gap="md">
            <Card
              p="md"
              className="pos-kpi-card"
              data-tone={activeShift ? 'success' : !businessStatus.open ? 'error' : 'warning'}
            >
              <Group justify="space-between" align="flex-end" wrap="wrap" gap="md">
                <Box style={{ flex: '1 1 280px' }}>
                  <Badge
                    color={activeShift ? 'teal' : !businessStatus.open ? 'red' : closedToday ? 'gray' : 'orange'}
                    variant="light"
                    mb={6}
                  >
                    {activeShift
                      ? `Caja abierta · ${activeShift.businessDate}`
                      : !businessStatus.open
                      ? businessStatus.isSunday
                        ? 'Domingo · No laborable'
                        : 'Carta pausada hoy'
                      : closedToday
                      ? 'Caja cerrada hoy'
                      : 'Caja cerrada'}
                  </Badge>
                  <Title order={4}>
                    {activeShift
                      ? 'Turno en curso (Caja abierta)'
                      : closedToday
                      ? `Cierre guardado (${lastClosedShift.businessDate})`
                      : `La caja de hoy aún no está abierta (${businessStatus.businessDate || 'Hoy'})`}
                  </Title>
                  <Text size="xs" c="dimmed" mt={4}>
                    {activeShift
                      ? `Empezaste con ${money(activeShift.opening)} · Debe haber en caja: ${money(activeShift.expectedCash)} · Corte automático a las 00:00 hrs`
                      : closedToday
                      ? `Debía haber: ${money(lastClosedShift.expectedCash)}${lastClosedShift.countedCash != null ? ` · Contado: ${money(lastClosedShift.countedCash)}` : ''}`
                      : !businessStatus.open
                      ? 'Hoy figura como día cerrado. Si igual vas a atender, escribe el dinero inicial y pulsa Abrir caja.'
                      : 'Cuenta el efectivo para vuelto, escríbelo en la casilla y pulsa Abrir caja.'}
                  </Text>
                  {!closedToday && lastClosedShift && (
                    <Text size="12px" c="dimmed" mt={4}>
                      Último cierre ({lastClosedShift.businessDate}): esperado {money(lastClosedShift.expectedCash)}
                      {lastClosedShift.countedCash != null ? ` · contado ${money(lastClosedShift.countedCash)}` : ''}
                    </Text>
                  )}
                </Box>

                <Group align="flex-end" gap="sm" wrap="wrap" className="pos-shift-actions">
                  {(activeShift || !closedToday) && (
                    <Group align="flex-end" gap="xs" wrap="wrap">
                      <NumberInput
                        id="shift-opening-input"
                        label="Dinero inicial en caja (S/)"
                        min={0}
                        max={100000}
                        step={0.5}
                        decimalScale={2}
                        w={{ base: '100%', xs: 175 }}
                        value={openingInput}
                        onChange={v => setOpeningInput(v)}
                      />
                      <Button
                        id="btn-open-shift"
                        color={activeShift ? 'gray' : 'teal'}
                        variant={activeShift ? 'default' : 'filled'}
                        h={36}
                        loading={busy}
                        onClick={handleOpenShift}
                      >
                        {activeShift ? 'Guardar monto' : 'Abrir caja'}
                      </Button>
                    </Group>
                  )}

                  {activeShift && (
                    <Button color="orange" h={36} onClick={() => setCloseModal(true)}>
                      Cerrar caja y contar dinero
                    </Button>
                  )}

                  {closedToday && (
                    <Button id="btn-reopen-shift" color="teal" h={36} loading={busy} onClick={handleReopenShift}>
                      Reabrir Caja
                    </Button>
                  )}

                  <Box className="pos-caja-divider-col">
                    <Text size="12px" fw={700} c="dimmed" mb={4}>
                      Carta para clientes (QR / Delivery):{' '}
                      <Text span inherit c={cartaOpen ? 'teal.7' : 'red.7'}>
                        {cartaOpen ? 'abierta' : 'cerrada'}
                      </Text>
                      {cartaMode === 'auto' ? ' · horario automático' : ' · a mano, solo hoy'}
                    </Text>
                    <Group gap="xs" wrap="wrap">
                      <Button
                        id="btn-carta-toggle"
                        variant="filled"
                        color={cartaOpen ? 'red' : 'teal'}
                        size="sm"
                        loading={busy}
                        onClick={() => handleCartaMode(cartaOpen ? 'closed' : 'open')}
                      >
                        {cartaOpen ? 'Cerrar carta' : 'Abrir carta'}
                      </Button>
                      {cartaMode !== 'auto' && (
                        <Button
                          id="btn-carta-auto"
                          variant="default"
                          size="sm"
                          loading={busy}
                          onClick={() => handleCartaMode('auto')}
                        >
                          Volver al horario
                        </Button>
                      )}
                    </Group>
                  </Box>
                </Group>
              </Group>
            </Card>

            <SimpleGrid cols={{ base: 2, md: 4 }} spacing={{ base: 'sm', sm: 'md' }}>
              <KpiStatCard
                label="Dinero inicial"
                value={money(opening)}
                hint="Con lo que abriste hoy"
                icon={IconCoins}
                iconColor="gray"
              />
              <KpiStatCard
                label="Cobrado en efectivo"
                value={money(cashIn)}
                valueColor="teal"
                hint="Billetes y monedas"
                icon={IconCash}
                iconColor="teal"
                tone="success"
              />
              <KpiStatCard
                label="Digital y Rappi"
                value={money(digitalIn)}
                hint="Yape, Plin, Tarjeta y Rappi"
                icon={IconDeviceMobile}
                iconColor="gray"
              />
              <Card p={{ base: 'sm', sm: 'md' }} className="pos-kpi-card pos-cash-expected-card">
                <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
                  <Text size="xs" fw={700} lh={1.2} lineClamp={2} opacity={0.85} style={{ flex: 1, minWidth: 0 }}>
                    Debe haber en caja
                  </Text>
                  <ThemeIcon color="brandGold" variant="light" size={32} radius="md" style={{ flexShrink: 0 }}>
                    <IconWallet size={17} />
                  </ThemeIcon>
                </Group>
                <Title order={2} mt="xs" fz={24} fw={800} lh={1.08} className="pos-num pos-cash-expected-value">
                  {money(expectedCash)}
                </Title>
                <Text size="xs" opacity={0.85} mt="xs">
                  Inicio + efectivo − gastos
                </Text>
              </Card>
            </SimpleGrid>

            <Card p="md">
              <Group justify="space-between" align="center" mb="md" wrap="wrap" gap="xs">
                <Group gap="xs" wrap="nowrap">
                  <Badge color="teal" variant="filled" size="lg">
                    Hoy{businessStatus.businessDate ? ` · ${businessStatus.businessDate.split('-').reverse().join('/')}` : ''}
                  </Badge>
                  <Title order={4}>Ventas y movimientos ({movements.length})</Title>
                </Group>
                <Button color="red" variant="light" leftSection={<IconMinus size={16} />} onClick={() => setExpModal(true)}>
                  Registrar gasto / salida
                </Button>
              </Group>

              {movements.length === 0 ? (
                <EmptyState
                  icon={IconWallet}
                  title="No hay movimientos en este turno"
                  description="Los cobros y gastos de caja aparecerán aquí."
                />
              ) : (
                <>
                  <Stack hiddenFrom="sm" gap="xs" className="pos-well">
                    {movements.map(m => (
                      <Paper
                        key={m.id}
                        p="sm"
                        withBorder
                        className="pos-order-item-card"
                        data-tone={m.amount >= 0 ? 'success' : 'error'}
                      >
                        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
                          <Box style={{ flex: 1, minWidth: 0 }}>
                            <Text size="sm" fw={700} lh={1.25}>
                              {m.desc}
                            </Text>
                            <Group gap={6} mt={4}>
                              <Badge size="xs" variant="light" color="gray">
                                {m.method}
                              </Badge>
                              {m.time && (
                                <Text size="xs" c="dimmed" className="pos-mono">
                                  {m.time}
                                </Text>
                              )}
                            </Group>
                          </Box>
                          <Text
                            size="md"
                            fw={800}
                            c={m.amount >= 0 ? 'teal' : 'red'}
                            className="pos-num"
                            style={{ whiteSpace: 'nowrap' }}
                          >
                            {m.amount >= 0 ? '+' : ''}
                            {money(m.amount)}
                          </Text>
                        </Group>
                      </Paper>
                    ))}
                  </Stack>

                  <Box visibleFrom="sm">
                    <Table.ScrollContainer minWidth={500}>
                      <Table highlightOnHover>
                        <Table.Thead>
                          <Table.Tr>
                            <Table.Th>Hora</Table.Th>
                            <Table.Th>Concepto</Table.Th>
                            <Table.Th>Método</Table.Th>
                            <Table.Th ta="right">Monto</Table.Th>
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {movements.map(m => (
                            <Table.Tr key={m.id}>
                              <Table.Td className="pos-mono">{m.time}</Table.Td>
                              <Table.Td fw={600}>{m.desc}</Table.Td>
                              <Table.Td>
                                <Badge variant="light" color="gray">
                                  {m.method}
                                </Badge>
                              </Table.Td>
                              <Table.Td ta="right">
                                <Text fw={700} c={m.amount >= 0 ? 'teal' : 'red'} className="pos-num">
                                  {m.amount >= 0 ? '+' : ''}
                                  {money(m.amount)}
                                </Text>
                              </Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    </Table.ScrollContainer>
                  </Box>
                </>
              )}
            </Card>
            <PendingReviewCard orders={state?.pendingReview || []} shiftOpen={Boolean(activeShift)} />
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="boletas" pt="md">
          <Card p="md">
            <Group justify="space-between" mb="md" wrap="wrap" gap="xs">
              <Box>
                <Title order={4}>Comprobantes internos de hoy</Title>
                <Text size="xs" c="dimmed">
                  Tickets de consumo emitidos al cobrar. Puedes buscarlos y reimprimirlos sin afectar la caja.
                </Text>
              </Box>
              {(state.boletas || []).length > 0 && (
                <TextInput
                  leftSection={<IconSearch size={16} />}
                  placeholder="Buscar ticket, código o cliente..."
                  value={boletaSearch}
                  onChange={e => setBoletaSearch(e.currentTarget.value)}
                  w={{ base: '100%', sm: 260 }}
                />
              )}
            </Group>

            {filteredBoletas.length === 0 ? (
              <EmptyState
                icon={IconReceipt}
                title="Sin tickets de consumo"
                description="Aún no se emitieron tickets en este turno o no coinciden con la búsqueda."
              />
            ) : (
              <Stack gap="xs" className="pos-well">
                {filteredBoletas.map(b => (
                  <Paper key={b.boletaNum} p="sm" withBorder className="pos-order-item-card" data-tone="accent">
                    <Group justify="space-between" wrap="wrap" gap="xs">
                      <Box style={{ flex: 1, minWidth: 180 }}>
                        <Group gap={6} mb={2}>
                          <Badge size="sm" variant="light" color="gray" className="pos-mono">
                            {b.boletaNum}
                          </Badge>
                          <Text size="xs" c="dimmed" className="pos-mono">
                            {b.code}
                          </Text>
                        </Group>
                        <Text size="sm" fw={700}>
                          {b.customer}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {b.paymentMethod} · {b.businessDate || b.date}
                        </Text>
                      </Box>
                      <Group gap="sm">
                        <Text size="md" fw={800} className="pos-num">
                          {money(b.total)}
                        </Text>
                        <Button size="sm" variant="default" leftSection={<IconPrinter size={15} />} onClick={() => openBoletaPreview(b)}>
                          Imprimir
                        </Button>
                      </Group>
                    </Group>
                  </Paper>
                ))}
              </Stack>
            )}
          </Card>
        </Tabs.Panel>

        <Tabs.Panel value="reportes" pt="md">
          <Stack gap="md">
            <ToolbarCard>
              <Group justify="space-between" align="center" wrap="wrap" gap="sm">
                <Box>
                  <Title order={4}>Resumen de ventas, cierres y gráficos</Title>
                  <Text size="xs" c="dimmed">
                    {reportData
                      ? `${reportData.range.startDate}${reportData.range.endDate !== reportData.range.startDate ? ` al ${reportData.range.endDate}` : ''}`
                      : 'Consulta historial y analítica del negocio.'}
                  </Text>
                </Box>
                <Group gap="xs" wrap="wrap">
                  <SegmentedControl
                    value={period}
                    onChange={p => {
                      setPeriod(p);
                      loadReport(p, reportDate);
                    }}
                    data={[
                      { label: 'Día', value: 'day' },
                      { label: 'Semana', value: 'week' },
                      { label: 'Mes', value: 'month' },
                      { label: 'Año', value: 'year' },
                    ]}
                  />
                  <TextInput
                    type="date"
                    value={reportDate}
                    onChange={e => {
                      const d = e.currentTarget.value;
                      setReportDate(d);
                      loadReport(period, d);
                    }}
                  />
                  <Button variant="default" leftSection={<IconDownload size={16} />} onClick={exportReportCsv} disabled={!reportData}>
                    Exportar CSV
                  </Button>
                </Group>
              </Group>
            </ToolbarCard>

            {reportData && (
              <>
                <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }} spacing="sm">
                  <KpiStatCard label="Ventas totales" value={money(reportData.summary.totalSales)} tone="accent" />
                  <KpiStatCard label="Efectivo" value={money(reportData.summary.cashSales)} valueColor="teal" tone="success" />
                  <KpiStatCard label="Digital" value={money(reportData.summary.digitalSales)} valueColor="brandGold" tone="accent" />
                  <KpiStatCard label="Gastos" value={money(reportData.summary.expensesTotal)} valueColor="red" tone="error" />
                  <KpiStatCard label="Flujo neto" value={money(reportData.summary.netCashFlow)} />
                  <KpiStatCard
                    label="Tickets · Prom."
                    value={`${reportData.summary.boletasCount} · ${money(reportData.summary.ticketAvg)}`}
                  />
                </SimpleGrid>

                <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
                  <Card p="md">
                    <Title order={5} mb={2}>
                      ¿Cómo pagan los clientes?
                    </Title>
                    <Text size="xs" c="dimmed" mb="md">
                      Distribución entre Efectivo, Yape, Plin, Tarjeta y Rappi
                    </Text>
                    {donutMethodsData.length === 0 ? (
                      <EmptyState title="Sin cobros en este periodo" />
                    ) : (
                      <Group align="center" gap="lg" wrap="wrap">
                        <DonutChart
                          data={donutMethodsData}
                          size={160}
                          thickness={24}
                          withTooltip
                          chartLabel={money(reportInsights.methodTotal)}
                        />
                        <Stack gap={6} style={{ flex: 1, minWidth: 160 }}>
                          {reportInsights.methodSlices.map(s => (
                            <Group key={s.key} justify="space-between">
                              <Text size="sm">{s.label}</Text>
                              <Group gap="xs">
                                <Text size="sm" fw={700} className="pos-num">
                                  {money(s.amount)}
                                </Text>
                                <Badge size="xs" variant="light">
                                  {s.pct}%
                                </Badge>
                              </Group>
                            </Group>
                          ))}
                        </Stack>
                      </Group>
                    )}
                  </Card>

                  <Card p="md">
                    <Title order={5} mb={2}>
                      ¿Por dónde piden más?
                    </Title>
                    <Text size="xs" c="dimmed" mb="md">
                      Canales: En mesa, Delivery y Para llevar
                    </Text>
                    {donutChannelsData.length === 0 ? (
                      <EmptyState title="Sin pedidos válidos en este periodo" />
                    ) : (
                      <Group align="center" gap="lg" wrap="wrap">
                        <DonutChart
                          data={donutChannelsData}
                          size={160}
                          thickness={24}
                          withTooltip
                          chartLabel={money(reportInsights.channelTotal)}
                        />
                        <Stack gap={6} style={{ flex: 1, minWidth: 160 }}>
                          {reportInsights.channelSlices.map(s => (
                            <Group key={s.key} justify="space-between">
                              <Text size="sm">
                                {s.label} ({s.count})
                              </Text>
                              <Group gap="xs">
                                <Text size="sm" fw={700} className="pos-num">
                                  {money(s.amount)}
                                </Text>
                                <Badge size="xs" variant="light">
                                  {s.pct}%
                                </Badge>
                              </Group>
                            </Group>
                          ))}
                        </Stack>
                      </Group>
                    )}
                  </Card>

                  <Card p="md">
                    <Title order={5} mb={2}>
                      {period === 'day' ? 'Histograma por hora (Hoy)' : 'Histograma: Ventas vs Gastos'}
                    </Title>
                    <Text size="xs" c="dimmed" mb="md">
                      {period === 'day'
                        ? 'Horas con mayor volumen de pedidos'
                        : 'Comparación entre ingresos por ventas y salidas de caja'}
                    </Text>
                    {barData.length === 0 ? (
                      <EmptyState title="Sin movimientos para graficar" />
                    ) : (
                      <BarChart
                        h={220}
                        data={barData}
                        dataKey={period === 'day' ? 'Hora' : 'Periodo'}
                        series={
                          period === 'day'
                            ? [{ name: 'Ventas', color: isDark ? 'brandGold.4' : 'brandGold.6' }]
                            : [
                                { name: 'Ventas', color: 'teal.6' },
                                { name: 'Gastos', color: 'red.6' },
                              ]
                        }
                        withLegend={period !== 'day'}
                        tickLine="y"
                      />
                    )}
                  </Card>

                  <Card p="md">
                    <Title order={5} mb={2}>
                      Productos más vendidos (Top 5)
                    </Title>
                    <Text size="xs" c="dimmed" mb="md">
                      Platos y bebidas con mayor demanda en el periodo
                    </Text>
                    {reportInsights.topProducts.length === 0 ? (
                      <EmptyState title="Sin productos vendidos aún" />
                    ) : (
                      <Stack gap="sm">
                        {reportInsights.topProducts.map((prod, idx) => {
                          const maxQty = Math.max(1, ...reportInsights.topProducts.map(p => p.qty));
                          return (
                            <Box key={prod.name}>
                              <Group justify="space-between" mb={4}>
                                <Text size="sm" fw={600}>
                                  {idx + 1}. {prod.name}
                                </Text>
                                <Text size="xs" c="dimmed" className="pos-num">
                                  {prod.qty} uds · <strong>{money(prod.revenue)}</strong>
                                </Text>
                              </Group>
                              <Progress value={Math.round((prod.qty / maxQty) * 100)} color="brandGold" size="md" radius="xl" />
                            </Box>
                          );
                        })}
                      </Stack>
                    )}
                  </Card>
                </SimpleGrid>

                <Grid gutter="md">
                  <Grid.Col span={{ base: 12, lg: 7 }}>
                    <Card p="md">
                      <Title order={5} mb="sm">
                        Detalle de {period === 'year' ? 'meses' : 'jornadas'}
                      </Title>
                      <Table.ScrollContainer minWidth={480}>
                        <Table highlightOnHover>
                          <Table.Thead>
                            <Table.Tr>
                              <Table.Th>{period === 'year' ? 'Mes' : 'Fecha'}</Table.Th>
                              <Table.Th>{period === 'year' ? 'Días' : 'Estado'}</Table.Th>
                              <Table.Th ta="right">Efectivo</Table.Th>
                              <Table.Th ta="right">Digital</Table.Th>
                              <Table.Th ta="right">Gastos</Table.Th>
                              <Table.Th ta="right">Total</Table.Th>
                            </Table.Tr>
                          </Table.Thead>
                          <Table.Tbody>
                            {(period === 'year' ? reportData.months || [] : reportData.shifts || []).map(row => (
                              <Table.Tr key={row.month || row.businessDate}>
                                <Table.Td className="pos-mono" fw={700}>
                                  {row.month || row.businessDate}
                                </Table.Td>
                                <Table.Td>
                                  {row.month ? (
                                    row.openDays
                                  ) : (
                                    <Badge size="xs" color={row.status === 'OPEN' ? 'teal' : row.status === 'AUTO_CLOSED' ? 'orange' : 'gray'}>
                                      {row.status === 'OPEN' ? 'Abierta' : row.status === 'AUTO_CLOSED' ? 'Auto 00:00' : 'Cerrada'}
                                    </Badge>
                                  )}
                                </Table.Td>
                                <Table.Td ta="right" className="pos-num">
                                  {money(row.cashSales)}
                                </Table.Td>
                                <Table.Td ta="right" className="pos-num">
                                  {money(row.digitalSales)}
                                </Table.Td>
                                <Table.Td ta="right" c="red" className="pos-num">
                                  {money(row.expensesTotal)}
                                </Table.Td>
                                <Table.Td ta="right" fw={800} className="pos-num">
                                  {money(row.totalSales ?? (row.cashSales || 0) + (row.digitalSales || 0))}
                                </Table.Td>
                              </Table.Tr>
                            ))}
                          </Table.Tbody>
                        </Table>
                      </Table.ScrollContainer>
                    </Card>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, lg: 5 }}>
                    <Card p="md">
                      <Title order={5} mb="sm">
                        Boletas del periodo ({reportData.boletas?.length || 0})
                      </Title>
                      <Stack gap="xs" mah={320} className="pos-well" style={{ overflowY: 'auto' }}>
                        {(reportData.boletas || []).map(b => (
                          <Paper key={b.boletaNum} p="xs" className="pos-order-item-card" data-tone="accent" withBorder>
                            <Group justify="space-between" wrap="nowrap" gap="xs">
                              <Box style={{ flex: 1, minWidth: 0 }}>
                                <Text size="xs" fw={700} className="pos-mono" truncate>
                                  {b.boletaNum} ({b.code})
                                </Text>
                                <Text size="xs" c="dimmed" truncate>
                                  {b.customer} · {b.paymentMethod}
                                </Text>
                              </Box>
                              <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
                                <Text size="sm" fw={700} className="pos-num">
                                  {money(b.total)}
                                </Text>
                                <Button size="xs" variant="default" onClick={() => openBoletaPreview(b)}>
                                  Ver
                                </Button>
                              </Group>
                            </Group>
                          </Paper>
                        ))}
                      </Stack>
                    </Card>
                  </Grid.Col>
                </Grid>
              </>
            )}
          </Stack>
        </Tabs.Panel>
      </Tabs>

      <Modal opened={expModal} onClose={() => setExpModal(false)} title="Registrar gasto o salida de caja" size="sm">
        <form onSubmit={handleAddExpense}>
          <Stack gap="sm">
            <TextInput
              label="¿En qué se gastó?"
              required
              placeholder="Ej. Compra de hielo, pasaje delivery"
              value={expDesc}
              onChange={e => setExpDesc(e.currentTarget.value)}
            />
            <NumberInput
              label="Monto retirado (S/)"
              required
              min={0.5}
              max={100000}
              decimalScale={2}
              value={expAmount}
              onChange={v => setExpAmount(v)}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setExpModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" color="red" loading={busy}>
                Registrar salida
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <Modal opened={closeModal} onClose={() => setCloseModal(false)} title="Cerrar caja y contar dinero" size="sm">
        <form onSubmit={handleCloseShift}>
          <Stack gap="sm">
            <Paper p="sm" className="pos-surface-subtle" withBorder>
              <Text size="xs" c="dimmed">
                Debe haber en gaveta según el sistema:
              </Text>
              <Title order={3} className="pos-num">
                {money(expectedCash)}
              </Title>
            </Paper>
            <NumberInput
              label="Efectivo contado físicamente (S/)"
              placeholder="Deja vacío si no cuentas aún"
              min={0}
              max={1000000}
              decimalScale={2}
              value={countedCash}
              onChange={setCountedCash}
            />
            <TextInput
              label="Observación de cierre (opcional)"
              placeholder="Ej. Todo conforme"
              value={closeNotes}
              onChange={e => setCloseNotes(e.currentTarget.value)}
            />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setCloseModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" color="orange" loading={busy}>
                Confirmar cierre de caja
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
