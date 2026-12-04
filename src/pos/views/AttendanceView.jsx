import React, { useCallback, useEffect, useState } from 'react';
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
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconClock, IconPlus, IconUserCheck, IconUserPlus } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { EmptyState, ModuleHeader, ToolbarCard } from '../components/PosUi.jsx';

function currentLimaTime() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Lima',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export function AttendanceView() {
  const { businessStatus, notify, triggerCue } = usePos();
  const [date, setDate] = useState(() => businessStatus.businessDate || new Date().toISOString().slice(0, 10));
  const [employees, setEmployees] = useState([]);
  const [records, setRecords] = useState([]);
  const [empId, setEmpId] = useState('');
  const [clockIn, setClockIn] = useState(() => currentLimaTime());
  const [note, setNote] = useState('');
  const [empModal, setEmpModal] = useState(false);
  const [empName, setEmpName] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(
    async targetDate => {
      try {
        const [empRes, attRes] = await Promise.all([posApi.getEmployees(), posApi.getAttendance(targetDate)]);
        if (empRes?.employees) {
          setEmployees(empRes.employees);
          if (!empId && empRes.employees[0]) setEmpId(empRes.employees[0].id);
        }
        if (attRes?.records) setRecords(attRes.records);
      } catch (err) {
        notify('Error al cargar asistencia', err.message, 'red');
      }
    },
    [empId, notify]
  );

  useEffect(() => {
    if (date) loadAll(date);
  }, [date, loadAll]);

  const handleClockIn = async e => {
    e.preventDefault();
    if (!empId) return;
    setBusy(true);
    try {
      await posApi.recordAttendance({ employeeId: empId, date, clockIn, clockOut: '', note: note.trim() });
      await loadAll(date);
      triggerCue('action-success');
      notify('Ingreso registrado', 'Se marcó el ingreso del trabajador.', 'teal');
      setNote('');
    } catch (err) {
      triggerCue('error');
      notify('Error', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkClockOut = async rec => {
    setBusy(true);
    try {
      await posApi.updateAttendance(rec.id, {
        employeeId: rec.employeeId,
        date: rec.date,
        clockIn: rec.clockIn,
        clockOut: currentLimaTime(),
        note: rec.note || '',
      });
      await loadAll(date);
      triggerCue('action-success');
      notify('Salida registrada', `Se registró la salida de ${rec.employeeName}.`, 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEmployee = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await posApi.saveEmployee(null, empName.trim());
      await loadAll(date);
      if (res?.employee?.id) setEmpId(res.employee.id);
      triggerCue('action-success');
      notify('Personal agregado', `${empName.trim()} fue registrado.`, 'teal');
      setEmpName('');
      setEmpModal(false);
    } catch (err) {
      triggerCue('error');
      notify('Error', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const onShiftCount = records.filter(r => !r.clockOut).length;

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Asistencia"
        subtitle="Control diario de ingresos y salidas de turno por trabajador"
        helpTitle="Control de asistencia diaria"
        helpText={
          <>
            1. Elige la fecha. · 2. Selecciona al trabajador y pulsa <strong>Registrar ingreso</strong>. · 3. Cuando
            termine su turno, pulsa <strong>Marcar salida</strong> en la lista.
          </>
        }
        actions={
          <Button variant="default" size="sm" leftSection={<IconUserPlus size={16} />} onClick={() => setEmpModal(true)}>
            Agregar trabajador
          </Button>
        }
      />

      <ToolbarCard>
        <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
          <TextInput type="date" label="Fecha de trabajo" value={date} onChange={e => setDate(e.currentTarget.value)} w={{ base: '100%', sm: 210 }} />
          <Badge color={onShiftCount > 0 ? 'teal' : 'gray'} variant="light" size="md">
            En turno: {onShiftCount}
          </Badge>
        </Group>
      </ToolbarCard>

      <Grid gutter="md" align="flex-start">
        <Grid.Col span={{ base: 12, md: 4 }} className="pos-sticky-aside">
          <Card p="md" className="pos-kpi-card" data-tone="accent">
            <Title order={4} mb="md">
              Registrar ingreso
            </Title>
            <form onSubmit={handleClockIn}>
              <Stack gap="sm">
                <Select
                  label="Trabajador"
                  required
                  placeholder={employees.length === 0 ? 'Primero agrega un trabajador' : 'Elige un trabajador'}
                  data={employees.map(emp => ({ value: emp.id, label: emp.name }))}
                  value={empId}
                  onChange={v => v && setEmpId(v)}
                  searchable
                  disabled={employees.length === 0}
                />
                <TextInput type="time" label="Hora de ingreso" required value={clockIn} onChange={e => setClockIn(e.currentTarget.value)} disabled={employees.length === 0} />
                <TextInput label="Nota (opcional)" placeholder="Ej. Turno tarde" value={note} onChange={e => setNote(e.currentTarget.value)} disabled={employees.length === 0} />
                <Button type="submit" h={42} loading={busy} disabled={employees.length === 0 || !empId} leftSection={<IconPlus size={16} />}>
                  Registrar ingreso
                </Button>
              </Stack>
            </form>
          </Card>
        </Grid.Col>

        <Grid.Col span={{ base: 12, md: 8 }}>
          <Card p="md">
            <Group justify="space-between" align="center" mb="md">
              <Title order={4}>Registros del día ({records.length})</Title>
            </Group>
            {records.length === 0 ? (
              <EmptyState
                icon={IconUserCheck}
                title="No hay ingresos registrados"
                description="Los ingresos y salidas de esta fecha aparecerán aquí."
              />
            ) : (
              <>
                <Stack hiddenFrom="sm" gap="xs" className="pos-well">
                  {records.map(r => (
                    <Paper key={r.id} p="sm" withBorder className="pos-order-item-card" data-tone={r.clockOut ? 'neutral' : 'success'}>
                      <Group justify="space-between" align="flex-start" gap="xs">
                        <Box>
                          <Text size="sm" fw={700}>
                            {r.employeeName}
                          </Text>
                          <Text size="xs" c="dimmed" className="pos-mono">
                            Ingreso: {r.clockIn} {r.clockOut ? `· Salida: ${r.clockOut}` : ''}
                          </Text>
                          {r.note && (
                            <Text size="xs" c="dimmed" mt={2}>
                              Nota: {r.note}
                            </Text>
                          )}
                        </Box>
                        {r.clockOut ? (
                          <Badge color="gray" className="pos-mono">
                            {r.clockOut}
                          </Badge>
                        ) : (
                          <Badge color="teal" variant="light">
                            En turno
                          </Badge>
                        )}
                      </Group>
                      {!r.clockOut && (
                        <>
                          <Divider my="xs" />
                          <Group justify="flex-end">
                            <Button size="xs" variant="default" leftSection={<IconClock size={14} />} loading={busy} onClick={() => handleMarkClockOut(r)}>
                              Marcar salida
                            </Button>
                          </Group>
                        </>
                      )}
                    </Paper>
                  ))}
                </Stack>

                <Box visibleFrom="sm">
                  <Table.ScrollContainer minWidth={480}>
                    <Table highlightOnHover>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Trabajador</Table.Th>
                          <Table.Th>Ingreso</Table.Th>
                          <Table.Th>Salida</Table.Th>
                          <Table.Th>Nota</Table.Th>
                          <Table.Th ta="right">Acción</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {records.map(r => (
                          <Table.Tr key={r.id}>
                            <Table.Td fw={700}>{r.employeeName}</Table.Td>
                            <Table.Td className="pos-mono">{r.clockIn}</Table.Td>
                            <Table.Td>
                              {r.clockOut ? (
                                <Badge color="gray" className="pos-mono">
                                  {r.clockOut}
                                </Badge>
                              ) : (
                                <Badge color="teal" variant="light">
                                  En turno
                                </Badge>
                              )}
                            </Table.Td>
                            <Table.Td fz="xs" c="dimmed">
                              {r.note || '—'}
                            </Table.Td>
                            <Table.Td ta="right">
                              {!r.clockOut && (
                                <Button size="xs" variant="default" leftSection={<IconClock size={14} />} loading={busy} onClick={() => handleMarkClockOut(r)}>
                                  Marcar salida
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
        </Grid.Col>
      </Grid>

      <Modal opened={empModal} onClose={() => setEmpModal(false)} title="Nuevo trabajador" size="sm">
        <form onSubmit={handleCreateEmployee}>
          <Stack gap="sm">
            <TextInput label="Nombre completo" required placeholder="Ej. Luis Mendoza" value={empName} onChange={e => setEmpName(e.currentTarget.value)} />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setEmpModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={busy}>
                Guardar
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
