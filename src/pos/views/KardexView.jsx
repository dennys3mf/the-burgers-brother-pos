import React, { useMemo, useState } from 'react';
import { Badge, Box, Button, Card, Divider, Group, Modal, Paper, Select, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { IconDownload, IconHistory, IconRotate, IconSearch } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { filterKardexMovements, normalizeKardexMovement } from '../../../public/pos/views.js';
import { EmptyState, ModuleHeader, stationBadgeColor, ToolbarCard } from '../components/PosUi.jsx';

// null means the movement has no snapshot (legacy row), which is not the same as zero stock.
function fmtStock(value, unit) {
  if (value === null || value === undefined) return '—';
  return unit ? `${value} ${unit}` : String(value);
}

export function KardexView() {
  const { state, syncNow, refreshAfterWrite, notify, triggerCue } = usePos();
  const [search, setSearch] = useState('');
  const [station, setStation] = useState('ALL');
  const [type, setType] = useState('ALL');
  const [date, setDate] = useState('');

  const [corrTarget, setCorrTarget] = useState(null);
  const [corrReason, setCorrReason] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () =>
      filterKardexMovements(state.kardex || [], state.ingredients || [], { search, station, type, date }).map(m =>
        normalizeKardexMovement(m, state.ingredients || [])
      ),
    [state.kardex, state.ingredients, search, station, type, date]
  );

  const exportCsv = () => {
    const rows = [
      ['Fecha', 'Insumo', 'Unidad', 'Estación', 'Tipo', 'Documento', 'Stock Ant', 'Cambio', 'Stock Final'],
      ...filtered.map(m => [m.date, m.item, m.unit, m.station ?? '', m.type, m.doc, m.prevStock ?? '', m.qty, m.newStock ?? '']),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'kardex.csv';
    a.click();
  };

  const handleCorrect = async e => {
    e.preventDefault();
    if (!corrTarget) return;
    setBusy(true);
    try {
      await posApi.correctKardex(corrTarget.id, corrReason.trim() || 'Corrección operativa');
      refreshAfterWrite();
      triggerCue('action-success');
      notify('Kardex corregido', 'Se generó el contra-movimiento correspondiente.', 'teal');
      setCorrTarget(null);
      setCorrReason('');
    } catch (err) {
      triggerCue('error');
      notify('Error al corregir', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Kardex"
        subtitle="Historial inmutable de entradas, salidas por pedidos, mermas y correcciones"
        helpTitle="Historial de movimientos de stock (Kardex)"
        helpText="Muestra automáticamente todo lo que entra (compras) y todo lo que sale (ventas, mermas o ajustes). Si hubo un error en un movimiento, puedes revertirlo desde el botón Corregir."
        actions={
          <Button variant="default" size="sm" leftSection={<IconDownload size={16} />} disabled={filtered.length === 0} onClick={exportCsv}>
            Exportar CSV
          </Button>
        }
      />

      <ToolbarCard>
        <Group gap="xs" wrap="wrap">
          <TextInput
            leftSection={<IconSearch size={16} />}
            placeholder="Código, pedido o insumo..."
            value={search}
            onChange={e => setSearch(e.currentTarget.value)}
            w={{ base: '100%', sm: 230 }}
          />
          <Select
            w={{ base: '100%', xs: '48%', sm: 165 }}
            value={station}
            onChange={v => setStation(v || 'ALL')}
            data={[
              { label: 'Todas estaciones', value: 'ALL' },
              { label: 'Cocina', value: 'COCINA' },
              { label: 'Barra', value: 'BARRA' },
            ]}
          />
          <Select
            w={{ base: '100%', xs: '48%', sm: 155 }}
            value={type}
            onChange={v => setType(v || 'ALL')}
            data={[
              { label: 'Todos los tipos', value: 'ALL' },
              { label: 'Entradas (+)', value: 'ENTRADA' },
              { label: 'Salidas (-)', value: 'SALIDA' },
              { label: 'Correcciones', value: 'CORRECCION' },
            ]}
          />
          <TextInput type="date" value={date} onChange={e => setDate(e.currentTarget.value)} w={{ base: '100%', sm: 165 }} />
        </Group>
      </ToolbarCard>

      <Card p="md">
        <Group justify="space-between" align="center" mb="md">
          <Title order={4}>Movimientos ({filtered.length})</Title>
        </Group>
        {filtered.length === 0 ? (
          <EmptyState
            icon={IconHistory}
            title="No hay movimientos en Kardex"
            description="Los ingresos, salidas de pedidos y ajustes aparecerán aquí."
          />
        ) : (
          <>
            <Stack hiddenFrom="sm" gap="xs" className="pos-well">
              {filtered.map(m => {
                const typeColor = m.type === 'ENTRADA' ? 'teal' : m.type === 'CORRECCION' ? 'orange' : 'red';
                const dataTone = m.type === 'ENTRADA' ? 'success' : m.type === 'CORRECCION' ? 'warning' : 'error';
                return (
                  <Paper key={m.id} p="sm" withBorder className="pos-order-item-card" data-tone={dataTone}>
                    <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
                      <Box style={{ flex: 1, minWidth: 0 }}>
                        <Group gap={6} mb={3} wrap="wrap">
                          <Badge size="xs" color={typeColor} variant="light">
                            {m.type}
                          </Badge>
                          {m.station ? (
                            <Badge size="xs" variant="light" color={stationBadgeColor(m.station)}>
                              {m.station}
                            </Badge>
                          ) : (
                            <Text span size="xs" c="dimmed" title="Movimiento antiguo sin estación registrada">—</Text>
                          )}
                        </Group>
                        <Text size="sm" fw={700} lh={1.25}>
                          {m.item}
                        </Text>
                        <Text size="xs" c="dimmed" className="pos-mono" mt={2}>
                          {m.doc} · {m.date}
                        </Text>
                      </Box>
                      <Box ta="right" style={{ flexShrink: 0 }}>
                        <Text size="md" fw={800} c={m.qty >= 0 ? 'teal' : 'red'} className="pos-num">
                          {m.qty >= 0 ? '+' : ''}
                          {m.qty}
                        </Text>
                        <Text size="xs" c="dimmed" className="pos-num">
                          {fmtStock(m.prevStock, m.unit)} → <strong>{fmtStock(m.newStock, m.unit)}</strong>
                        </Text>
                      </Box>
                    </Group>
                    <Divider my="xs" />
                    <Group justify="flex-end">
                      {m.corrected ? (
                        <Badge size="sm" color="gray">
                          Corregido
                        </Badge>
                      ) : (
                        <Button size="xs" variant="default" leftSection={<IconRotate size={14} />} onClick={() => setCorrTarget(m)}>
                          Corregir
                        </Button>
                      )}
                    </Group>
                  </Paper>
                );
              })}
            </Stack>

            <Box visibleFrom="sm">
              <Table.ScrollContainer minWidth={760}>
                <Table highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Fecha / Hora</Table.Th>
                      <Table.Th>Insumo</Table.Th>
                      <Table.Th>Estación</Table.Th>
                      <Table.Th>Tipo</Table.Th>
                      <Table.Th>Documento / Pedido</Table.Th>
                      <Table.Th ta="right">Stock ant.</Table.Th>
                      <Table.Th ta="right">Cambio</Table.Th>
                      <Table.Th ta="right">Stock final</Table.Th>
                      <Table.Th ta="right">Acción</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {filtered.map(m => (
                      <Table.Tr key={m.id}>
                        <Table.Td fz="xs" c="dimmed">
                          {m.date}
                        </Table.Td>
                        <Table.Td fw={700}>{m.item || <Text span c="dimmed">—</Text>}</Table.Td>
                        <Table.Td>
                          {m.station ? (
                            <Badge size="xs" variant="light" color={stationBadgeColor(m.station)}>
                              {m.station}
                            </Badge>
                          ) : (
                            <Text span size="xs" c="dimmed" title="Movimiento antiguo sin estación registrada">—</Text>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <Badge size="xs" color={m.type === 'ENTRADA' ? 'teal' : m.type === 'CORRECCION' ? 'orange' : 'red'} variant="light">
                            {m.type}
                          </Badge>
                        </Table.Td>
                        <Table.Td className="pos-mono" fz="xs">
                          {m.doc}
                        </Table.Td>
                        <Table.Td ta="right" className="pos-num">
                          {fmtStock(m.prevStock, m.unit)}
                        </Table.Td>
                        <Table.Td ta="right" fw={700} c={m.qty >= 0 ? 'teal' : 'red'} className="pos-num">
                          {m.qty >= 0 ? '+' : ''}
                          {m.qty}
                        </Table.Td>
                        <Table.Td ta="right" fw={700} className="pos-num">
                          {fmtStock(m.newStock, m.unit)}
                        </Table.Td>
                        <Table.Td ta="right">
                          {m.corrected ? (
                            <Badge size="xs" color="gray">
                              Corregido
                            </Badge>
                          ) : (
                            <Button size="xs" variant="default" leftSection={<IconRotate size={14} />} onClick={() => setCorrTarget(m)}>
                              Corregir
                            </Button>
                          )}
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

      <Modal opened={Boolean(corrTarget)} onClose={() => setCorrTarget(null)} title="Corregir movimiento en Kardex" size="sm">
        <form onSubmit={handleCorrect}>
          <Stack gap="sm">
            <Text size="sm">
              Se revertirá el movimiento de <strong>{corrTarget?.item}</strong> ({corrTarget?.qty}) creando un registro de
              corrección inmutable.
            </Text>
            <TextInput label="Motivo de corrección" required placeholder="Ej. Error de digitación" value={corrReason} onChange={e => setCorrReason(e.currentTarget.value)} />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setCorrTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" color="orange" loading={busy}>
                Revertir movimiento
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
