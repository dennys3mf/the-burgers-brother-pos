import React from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  Grid,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import {
  IconArrowRight,
  IconBellRinging,
  IconBook,
  IconCheck,
  IconChefHat,
  IconClock,
  IconCup,
  IconPackage,
  IconPlus,
  IconReceiptOff,
  IconWallet,
} from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import {
  computeDashboardModel,
  formatElapsedFromOrder,
  formatOrderDateParts,
  getOrderStatusMeta,
  money,
  orderOriginText,
} from '../../../public/pos/views.js';
import { orderStations } from '../../../public/preparation.js';
import { EmptyState, KpiStatCard, ModuleHeader, NoteCallout, TONE_COLOR } from '../components/PosUi.jsx';

export function DashboardView({ onOpenDeliveryVerify, onOpenCollect }) {
  const { state, staffArea, activeShift, businessStatus, nowMs, navigate, setSelectedOrderId } = usePos();
  const isAdmin = staffArea === 'admin';
  const model = computeDashboardModel(state, { staffArea, activeShift, businessStatus, nowMs });
  const criticalCount = (state?.ingredients || []).filter(i => !i.archivedAt && Number(i.stock) <= 0).length;

  const openOrderDetail = orderId => {
    setSelectedOrderId(orderId);
    navigate('pedidos');
  };

  const kpiCards = isAdmin
    ? [
        {
          label: 'Por aprobar',
          value: model.pendingCount,
          hint: model.pendingCount > 0 ? 'Requiere revisión' : 'Sin pendientes',
          tone: model.pendingCount > 0 ? 'error' : undefined,
          color: model.pendingCount > 0 ? 'red' : 'gray',
          icon: IconBellRinging,
          onClick: () => navigate('pedidos'),
        },
        {
          label: 'En cocina',
          value: model.cocinaPending,
          hint: model.cocinaPending > 0 ? 'Comandas activas' : 'Sin comandas',
          tone: model.cocinaPending > 0 ? 'warning' : undefined,
          color: model.cocinaPending > 0 ? 'orange' : 'gray',
          icon: IconChefHat,
          onClick: () => navigate('cocina'),
        },
        {
          label: 'En barra',
          value: model.barraPending,
          hint: model.barraPending > 0 ? 'Por preparar' : 'Sin bebidas',
          tone: model.barraPending > 0 ? 'warning' : undefined,
          color: model.barraPending > 0 ? 'orange' : 'gray',
          icon: IconCup,
          onClick: () => navigate('barra'),
        },
        {
          label: 'Por entregar',
          value: model.readyCount,
          hint: model.readyCount > 0 ? 'Listos para despacho' : 'Al día',
          tone: model.readyCount > 0 ? 'success' : undefined,
          color: model.readyCount > 0 ? 'teal' : 'gray',
          icon: IconCheck,
          onClick: () => navigate('pedidos'),
        },
      ]
    : [
        {
          label: 'Platos (Cocina)',
          value: model.cocinaPending,
          hint: model.cocinaPending > 0 ? 'Por preparar' : 'Sin pendientes',
          tone: model.cocinaPending > 0 ? 'warning' : undefined,
          color: model.cocinaPending > 0 ? 'orange' : 'gray',
          icon: IconChefHat,
          onClick: () => navigate('cocina'),
        },
        {
          label: 'Bebidas (Barra)',
          value: model.barraPending,
          hint: model.barraPending > 0 ? 'Por preparar' : 'Sin pendientes',
          tone: model.barraPending > 0 ? 'accent' : undefined,
          color: model.barraPending > 0 ? 'brandGold' : 'gray',
          icon: IconCup,
          onClick: () => navigate('barra'),
        },
      ];

  const visibleOrders = model.activeOrders.slice(0, 12);

  return (
    <Stack gap="lg">
      <ModuleHeader
        title="Inicio"
        subtitle="Resumen operativo del turno y seguimiento de pedidos"
        meta={
          <Badge color={activeShift ? 'teal' : 'orange'} variant="light" size="sm">
            {activeShift ? 'Caja abierta' : 'Caja por abrir'}
          </Badge>
        }
        actions={
          isAdmin ? (
            <Button
              visibleFrom="sm"
              size="sm"
              leftSection={<IconPlus size={16} />}
              onClick={() => navigate('nuevo-pedido')}
            >
              Nuevo pedido
            </Button>
          ) : (
            <Button
              variant="default"
              visibleFrom="sm"
              size="sm"
              leftSection={<IconBook size={16} />}
              onClick={() => navigate('carta')}
            >
              Ver carta
            </Button>
          )
        }
      />

      <Button
        hiddenFrom="sm"
        size="md"
        h={48}
        fullWidth
        leftSection={isAdmin ? <IconPlus size={18} /> : <IconChefHat size={18} />}
        onClick={() => navigate(isAdmin ? 'nuevo-pedido' : 'cocina')}
      >
        {isAdmin ? 'Nuevo pedido' : 'Abrir comandas'}
      </Button>

      <SimpleGrid cols={{ base: 2, md: isAdmin ? 4 : 2 }} spacing={{ base: 'sm', sm: 'md' }}>
        {kpiCards.map(card => (
          <KpiStatCard
            key={card.label}
            label={card.label}
            value={card.value}
            valueColor={card.value > 0 ? card.color : undefined}
            hint={card.hint}
            icon={card.icon}
            iconColor={card.color}
            tone={card.tone}
            actionHint
            onClick={card.onClick}
          />
        ))}
      </SimpleGrid>

      <Grid gutter="lg" align="flex-start">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Card p={{ base: 'sm', sm: 'md' }}>
            <Group justify="space-between" align="center" mb="md" wrap="nowrap">
              <Title order={4}>Pedidos activos ({model.activeOrders.length})</Title>
              <Button
                variant="subtle"
                size="xs"
                rightSection={<IconArrowRight size={14} />}
                onClick={() => navigate(isAdmin ? 'pedidos' : 'cocina')}
              >
                Ver todos
              </Button>
            </Group>

            {visibleOrders.length === 0 ? (
              <EmptyState
                icon={IconReceiptOff}
                title="No hay pedidos activos"
                description="Los pedidos por QR, Delivery o mostrador aparecerán aquí."
                action={
                  isAdmin ? (
                    <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => navigate('nuevo-pedido')}>
                      Crear pedido en mostrador
                    </Button>
                  ) : null
                }
              />
            ) : (
              <>
                <Stack hiddenFrom="sm" gap="xs" className="pos-well">
                  {visibleOrders.map(order => {
                    const st = getOrderStatusMeta(order);
                    const toneColor = TONE_COLOR[st.tone] || 'brandGold';
                    const dataTone =
                      st.tone === 'error'
                        ? 'error'
                        : st.tone === 'warning'
                        ? 'warning'
                        : st.tone === 'success'
                        ? 'success'
                        : 'accent';
                    const dateInfo = formatOrderDateParts(order);
                    const elapsed = formatElapsedFromOrder(order, nowMs) || '—';
                    const isPendingDelivery = isAdmin && order.status === 'POR_APROBAR' && order.channel === 'DELIVERY';
                    const isReadyUnpaid = isAdmin && order.status === 'LISTO_CHEF' && order.paymentStatus !== 'PAGADO';
                    const itemNotes = (order.items || [])
                      .filter(it => it && it.note)
                      .map(it => `${it.name}: ${it.note}`);
                    return (
                      <Paper
                        key={order.id}
                        p="sm"
                        withBorder
                        className="pos-order-item-card"
                        data-tone={dataTone}
                      >
                        <Group justify="space-between" wrap="nowrap" align="flex-start" gap="xs">
                          <Box style={{ flex: 1, minWidth: 0 }}>
                            <Text size="sm" fw={700} lh={1.25} truncate>
                              {orderOriginText(order)} · {order.customer || 'Cliente'}
                            </Text>
                            <Group gap={6} mt={3} wrap="nowrap">
                              <Text size="xs" c="dimmed" className="pos-mono" truncate>
                                {order.code}
                              </Text>
                              <Text size="xs" c="dimmed">
                                · {dateInfo.time || dateInfo.date}
                              </Text>
                            </Group>
                          </Box>
                          <Text
                            size="md"
                            fw={800}
                            className="pos-num"
                            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                          >
                            {money(order.total)}
                          </Text>
                        </Group>

                        {(order.note || itemNotes.length > 0) && (
                          <NoteCallout mt={8}>
                            {order.note ? (
                              <>
                                <strong>Nota del pedido:</strong> {order.note}
                              </>
                            ) : null}
                            {order.note && itemNotes.length > 0 ? ' · ' : ''}
                            {itemNotes.join(' · ')}
                          </NoteCallout>
                        )}

                        <Group justify="space-between" align="center" mt="sm" gap="xs">
                          <Group gap={6} wrap="wrap">
                            <Badge color={toneColor} variant="light" size="sm">
                              {st.label}
                            </Badge>
                            <Badge
                              variant="outline"
                              color="gray"
                              size="sm"
                              leftSection={<IconClock size={11} />}
                              className="pos-num"
                            >
                              {elapsed}
                            </Badge>
                          </Group>

                          {isPendingDelivery ? (
                            <Button size="xs" h={34} color="teal" onClick={() => onOpenDeliveryVerify(order)}>
                              Confirmar pago
                            </Button>
                          ) : isReadyUnpaid ? (
                            <Button size="xs" h={34} color="teal" variant="light" onClick={() => onOpenCollect(order)}>
                              Cobrar
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              h={34}
                              variant={order.status === 'POR_APROBAR' ? 'light' : 'default'}
                              onClick={() =>
                                isAdmin
                                  ? openOrderDetail(order.id)
                                  : navigate(orderStations(order)[0] === 'BARRA' ? 'barra' : 'cocina')
                              }
                            >
                              {isAdmin ? (order.status === 'POR_APROBAR' ? 'Revisar' : 'Ver') : 'Preparar'}
                            </Button>
                          )}
                        </Group>
                      </Paper>
                    );
                  })}
                </Stack>

                <Box visibleFrom="sm">
                  <Table.ScrollContainer minWidth={580}>
                    <Table highlightOnHover verticalSpacing="sm" horizontalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Cliente / Código</Table.Th>
                          <Table.Th>Canal</Table.Th>
                          <Table.Th style={{ whiteSpace: 'nowrap' }}>Fecha</Table.Th>
                          <Table.Th style={{ whiteSpace: 'nowrap' }}>Estado</Table.Th>
                          <Table.Th ta="right" style={{ whiteSpace: 'nowrap' }}>Total</Table.Th>
                          <Table.Th style={{ whiteSpace: 'nowrap' }}>Tiempo</Table.Th>
                          <Table.Th ta="right" style={{ whiteSpace: 'nowrap' }}>Acción</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {visibleOrders.map(order => {
                          const st = getOrderStatusMeta(order);
                          const toneColor = TONE_COLOR[st.tone] || 'brandGold';
                          const dateInfo = formatOrderDateParts(order);
                          const elapsed = formatElapsedFromOrder(order, nowMs) || '—';
                          const isPendingDelivery = isAdmin && order.status === 'POR_APROBAR' && order.channel === 'DELIVERY';
                          const isReadyUnpaid = isAdmin && order.status === 'LISTO_CHEF' && order.paymentStatus !== 'PAGADO';
                          const itemNotes = (order.items || [])
                            .filter(it => it && it.note)
                            .map(it => `${it.name}: ${it.note}`);
                          return (
                            <Table.Tr key={order.id}>
                              <Table.Td style={{ maxWidth: 230 }}>
                                <Text size="sm" fw={700} truncate>
                                  {order.customer || 'Cliente'}
                                </Text>
                                <Text size="xs" c="dimmed" className="pos-mono" truncate>
                                  {order.code}
                                </Text>
                                {(order.note || itemNotes.length > 0) && (
                                  <NoteCallout mt={6}>
                                    {order.note ? (
                                      <>
                                        <strong>Nota del pedido:</strong> {order.note}
                                      </>
                                    ) : null}
                                    {order.note && itemNotes.length > 0 ? ' · ' : ''}
                                    {itemNotes.join(' · ')}
                                  </NoteCallout>
                                )}
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs" fw={600}>{orderOriginText(order)}</Text>
                              </Table.Td>
                              <Table.Td style={{ whiteSpace: 'nowrap' }}>
                                <Text size="xs" fw={600} className="pos-num">
                                  {dateInfo.date}
                                </Text>
                                {dateInfo.time && (
                                  <Text size="xs" c="dimmed">
                                    {dateInfo.time}
                                  </Text>
                                )}
                              </Table.Td>
                              <Table.Td style={{ whiteSpace: 'nowrap' }}>
                                <Badge
                                  color={toneColor}
                                  variant="light"
                                  w="fit-content"
                                  style={{ flexShrink: 0, maxWidth: 'none' }}
                                >
                                  {st.label}
                                </Badge>
                              </Table.Td>
                              <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                                <Text size="sm" fw={800} className="pos-num" style={{ whiteSpace: 'nowrap' }}>
                                  {money(order.total)}
                                </Text>
                              </Table.Td>
                              <Table.Td style={{ whiteSpace: 'nowrap' }}>
                                <Badge variant="outline" color="gray" size="sm" className="pos-num">
                                  {elapsed}
                                </Badge>
                              </Table.Td>
                              <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                                {isPendingDelivery ? (
                                  <Button size="xs" color="teal" onClick={() => onOpenDeliveryVerify(order)}>
                                    Confirmar pago
                                  </Button>
                                ) : isReadyUnpaid ? (
                                  <Button size="xs" color="teal" variant="light" onClick={() => onOpenCollect(order)}>
                                    Cobrar
                                  </Button>
                                ) : (
                                  <Button
                                    size="xs"
                                    variant={order.status === 'POR_APROBAR' ? 'light' : 'default'}
                                    onClick={() =>
                                      isAdmin
                                        ? openOrderDetail(order.id)
                                        : navigate(orderStations(order)[0] === 'BARRA' ? 'barra' : 'cocina')
                                    }
                                  >
                                    {isAdmin ? (order.status === 'POR_APROBAR' ? 'Revisar' : 'Ver') : 'Preparar'}
                                  </Button>
                                )}
                              </Table.Td>
                            </Table.Tr>
                          );
                        })}
                      </Table.Tbody>
                    </Table>
                  </Table.ScrollContainer>
                </Box>
              </>
            )}
          </Card>
        </Grid.Col>

        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Stack gap="md">
            {isAdmin ? (
              <>
                <Card p="md" className="pos-cash-expected-card">
                  <Group justify="space-between" align="center" mb="xs">
                    <Group gap="xs">
                      <Text size="xs" fw={700} tt="uppercase" opacity={0.85}>
                        Caja del día
                      </Text>
                      <Badge size="xs" color={activeShift ? 'teal' : 'orange'} variant="filled">
                        {activeShift ? 'Abierta' : 'Sin abrir'}
                      </Badge>
                    </Group>
                    <ThemeIcon color={activeShift ? 'teal' : 'gray'} variant="light" size={32}>
                      <IconWallet size={17} />
                    </ThemeIcon>
                  </Group>
                  <Title order={2} fz={28} fw={800} className="pos-num pos-cash-expected-value">
                    {money(model.expectedCash)}
                  </Title>
                  <Text size="xs" opacity={0.85} mt={4}>
                    {activeShift
                      ? 'Efectivo esperado en gaveta ahora'
                      : 'Abre la caja del turno para registrar movimientos'}
                  </Text>
                  <Button
                    variant="default"
                    size="sm"
                    mt="md"
                    fullWidth
                    rightSection={<IconArrowRight size={14} />}
                    onClick={() => navigate('caja')}
                  >
                    Ir a Caja y reportes
                  </Button>
                </Card>

                <Card
                  p="md"
                  className="pos-kpi-card"
                  data-tone={model.lowStockCount > 0 ? 'warning' : 'success'}
                >
                  <Group justify="space-between" align="center" mb="xs">
                    <Text size="xs" fw={700} tt="uppercase" c="dimmed">
                      Alertas de inventario
                    </Text>
                    <ThemeIcon color={model.lowStockCount > 0 ? 'orange' : 'teal'} variant="light" size={32}>
                      <IconPackage size={17} />
                    </ThemeIcon>
                  </Group>
                  <Title order={2} fz={28} fw={800} c={model.lowStockCount > 0 ? 'orange' : 'teal'} className="pos-num">
                    {model.lowStockCount}
                  </Title>
                  <Text size="xs" c="dimmed" mt={4}>
                    {model.lowStockCount > 0
                      ? `Insumos por debajo del mínimo (${criticalCount} críticos)`
                      : 'Todos los insumos están en nivel óptimo.'}
                  </Text>
                  <Button
                    variant="default"
                    size="sm"
                    mt="md"
                    fullWidth
                    rightSection={<IconArrowRight size={14} />}
                    onClick={() => navigate('inventario')}
                  >
                    Revisar inventario
                  </Button>
                </Card>
              </>
            ) : (
              <Card p="md">
                <Group justify="space-between" mb="xs">
                  <Text size="xs" fw={700} tt="uppercase" c="dimmed">
                    Accesos de estación
                  </Text>
                  <ThemeIcon color="brandGold" variant="light" size={32}>
                    <IconChefHat size={17} />
                  </ThemeIcon>
                </Group>
                <Text size="sm" c="dimmed" mb="md">
                  Revisa las comandas aprobadas separadas por estación y márcalas como listas al despachar.
                </Text>
                <Stack gap="xs">
                  <Button variant="filled" size="md" onClick={() => navigate('cocina')}>
                    Ir a Cocina ({model.cocinaPending})
                  </Button>
                  <Button variant="default" size="md" onClick={() => navigate('barra')}>
                    Ir a Barra ({model.barraPending})
                  </Button>
                </Stack>
              </Card>
            )}
          </Stack>
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
