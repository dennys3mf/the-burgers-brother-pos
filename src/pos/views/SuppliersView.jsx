import React, { useMemo, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Group,
  Modal,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { IconPlus, IconShoppingCart, IconTruck, IconUserPlus } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { money } from '../../../public/pos/views.js';
import { EmptyState, ModuleHeader, ToolbarCard } from '../components/PosUi.jsx';

export function SuppliersView() {
  const { state, syncNow, notify, triggerCue } = usePos();
  const [tab, setTab] = useState('directory');
  const [lifecycle, setLifecycle] = useState('active');
  const [busy, setBusy] = useState(false);

  const [supModal, setSupModal] = useState(false);
  const [supForm, setSupForm] = useState({ id: '', name: '', ruc: '', category: 'Insumos', contact: '' });

  const [purModal, setPurModal] = useState(false);
  const [purForm, setPurForm] = useState({ supplier: '', ingredientId: '', doc: '', quantity: 1, total: 0 });

  const suppliers = useMemo(
    () =>
      (state.suppliers || []).filter(s =>
        lifecycle === 'ALL' ? true : lifecycle === 'archived' ? Boolean(s.archivedAt) : !s.archivedAt
      ),
    [state.suppliers, lifecycle]
  );

  const activeSuppliers = (state.suppliers || []).filter(s => !s.archivedAt);
  const activeIngredients = (state.ingredients || []).filter(i => !i.archivedAt);

  const openSupModal = s => {
    setSupForm(s ? { id: s.id, name: s.name, ruc: s.ruc, category: s.category, contact: s.contact } : { id: '', name: '', ruc: '', category: 'Insumos', contact: '' });
    setSupModal(true);
  };

  const handleSaveSupplier = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await posApi.saveSupplier(supForm.id || null, {
        name: supForm.name.trim(),
        ruc: supForm.ruc.trim(),
        category: supForm.category.trim(),
        contact: supForm.contact.trim(),
      });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Proveedores', supForm.id ? 'Proveedor actualizado.' : 'Proveedor registrado.', 'teal');
      setSupModal(false);
    } catch (err) {
      triggerCue('error');
      notify('Error', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePurchase = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await posApi.recordPurchase({
        supplier: purForm.supplier || 'Proveedor directo',
        ingredientId: purForm.ingredientId,
        doc: purForm.doc.trim(),
        quantity: Number(purForm.quantity),
        total: Number(purForm.total),
      });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Compra registrada', 'El stock subió automáticamente en Inventario y Kardex.', 'teal');
      setPurModal(false);
    } catch (err) {
      triggerCue('error');
      notify('Error al registrar compra', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Proveedores"
        subtitle="Directorio de abastecimiento y registro de facturas con ingreso a Inventario"
        helpTitle="Proveedores y compras de mercadería"
        helpText="Guarda a quién le compras insumos y registra tus facturas o boletas de compra. Al registrar una compra, el stock del inventario sube automáticamente."
        actions={
          <>
            <Button variant="default" size="sm" leftSection={<IconUserPlus size={16} />} onClick={() => openSupModal(null)}>
              Nuevo proveedor
            </Button>
            <Button
              size="sm"
              leftSection={<IconShoppingCart size={16} />}
              disabled={activeIngredients.length === 0}
              onClick={() => {
                setPurForm({
                  supplier: activeSuppliers[0]?.name || 'Proveedor directo',
                  ingredientId: activeIngredients[0]?.id || '',
                  doc: '',
                  quantity: 1,
                  total: 0,
                });
                setPurModal(true);
              }}
            >
              Registrar compra
            </Button>
          </>
        }
      />

      <ToolbarCard>
        <Group justify="space-between" align="center" wrap="wrap" gap="xs">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            data={[
              { label: `Directorio (${suppliers.length})`, value: 'directory' },
              { label: `Compras (${(state.purchases || []).length})`, value: 'purchases' },
            ]}
          />
          {tab === 'directory' && (
            <Select
              w={{ base: '100%', sm: 165 }}
              value={lifecycle}
              onChange={v => setLifecycle(v || 'active')}
              data={[
                { label: 'Activos', value: 'active' },
                { label: 'Archivados', value: 'archived' },
                { label: 'Todos', value: 'ALL' },
              ]}
            />
          )}
        </Group>
      </ToolbarCard>

      <Card p="md">
        {tab === 'directory' ? (
          suppliers.length === 0 ? (
            <EmptyState
              icon={IconTruck}
              title="Sin proveedores en esta vista"
              description="Registra tus proveedores habituales para agilizar las compras de mercadería."
            />
          ) : (
            <>
              <Stack hiddenFrom="sm" gap="xs" className="pos-well">
                {suppliers.map(s => (
                  <Paper key={s.id} p="sm" withBorder className="pos-order-item-card" data-tone={s.archivedAt ? 'neutral' : 'accent'}>
                    <Group justify="space-between" align="flex-start" gap="xs">
                      <Box style={{ flex: 1, minWidth: 0 }}>
                        <Text fw={700} size="sm">
                          {s.name}
                        </Text>
                        <Text size="xs" c="dimmed" className="pos-mono">
                          RUC: {s.ruc || '—'} · {s.contact || 'Sin contacto'}
                        </Text>
                      </Box>
                      <Badge variant="light" color="gray" size="xs">
                        {s.category || 'General'}
                      </Badge>
                    </Group>
                    <Divider my="xs" />
                    <Group justify="flex-end" gap="xs">
                      {s.archivedAt ? (
                        <Button
                          size="xs"
                          variant="default"
                          onClick={async () => {
                            await posApi.restoreSupplier(s.id);
                            await syncNow({ force: true });
                          }}
                        >
                          Restaurar
                        </Button>
                      ) : (
                        <>
                          <Button size="xs" variant="default" onClick={() => openSupModal(s)}>
                            Editar
                          </Button>
                          <Button
                            size="xs"
                            variant="subtle"
                            color="red"
                            onClick={async () => {
                              await posApi.archiveSupplier(s.id);
                              await syncNow({ force: true });
                            }}
                          >
                            Archivar
                          </Button>
                        </>
                      )}
                    </Group>
                  </Paper>
                ))}
              </Stack>

              <Box visibleFrom="sm">
                <Table.ScrollContainer minWidth={560}>
                  <Table highlightOnHover>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Razón social / RUC</Table.Th>
                        <Table.Th>Rubro</Table.Th>
                        <Table.Th>Contacto</Table.Th>
                        <Table.Th ta="right">Acciones</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {suppliers.map(s => (
                        <Table.Tr key={s.id}>
                          <Table.Td>
                            <Text fw={700} size="sm">
                              {s.name}
                            </Text>
                            <Text size="xs" c="dimmed" className="pos-mono">
                              RUC: {s.ruc || '—'}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge variant="light" color="gray">
                              {s.category || 'General'}
                            </Badge>
                          </Table.Td>
                          <Table.Td>{s.contact || '—'}</Table.Td>
                          <Table.Td ta="right">
                            <Group justify="flex-end" gap={6}>
                              {s.archivedAt ? (
                                <Button
                                  size="xs"
                                  variant="default"
                                  onClick={async () => {
                                    await posApi.restoreSupplier(s.id);
                                    await syncNow({ force: true });
                                  }}
                                >
                                  Restaurar
                                </Button>
                              ) : (
                                <>
                                  <Button size="xs" variant="default" onClick={() => openSupModal(s)}>
                                    Editar
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="subtle"
                                    color="red"
                                    onClick={async () => {
                                      await posApi.archiveSupplier(s.id);
                                      await syncNow({ force: true });
                                    }}
                                  >
                                    Archivar
                                  </Button>
                                </>
                              )}
                            </Group>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              </Box>
            </>
          )
        ) : (state.purchases || []).length === 0 ? (
          <EmptyState
            icon={IconShoppingCart}
            title="Sin compras registradas"
            description="Usa Registrar compra para ingresar facturas y aumentar el stock automáticamente."
          />
        ) : (
          <>
            <Stack hiddenFrom="sm" gap="xs" className="pos-well">
              {(state.purchases || []).map(p => (
                <Paper key={p.id} p="sm" withBorder className="pos-order-item-card" data-tone="success">
                  <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
                    <Box style={{ flex: 1, minWidth: 0 }}>
                      <Text size="sm" fw={700}>
                        {p.item}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {p.supplier} · <span className="pos-mono">{p.doc}</span>
                      </Text>
                    </Box>
                    <Text size="md" fw={800} className="pos-num pos-accent-text" style={{ whiteSpace: 'nowrap' }}>
                      {money(p.total)}
                    </Text>
                  </Group>
                </Paper>
              ))}
            </Stack>

            <Box visibleFrom="sm">
              <Table.ScrollContainer minWidth={560}>
                <Table highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Insumo</Table.Th>
                      <Table.Th>Proveedor</Table.Th>
                      <Table.Th>Documento / Factura</Table.Th>
                      <Table.Th ta="right">Total</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {(state.purchases || []).map(p => (
                      <Table.Tr key={p.id}>
                        <Table.Td fw={700}>{p.item}</Table.Td>
                        <Table.Td>{p.supplier}</Table.Td>
                        <Table.Td className="pos-mono" fz="xs">
                          {p.doc}
                        </Table.Td>
                        <Table.Td ta="right" fw={700} className="pos-num">
                          {money(p.total)}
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

      <Modal opened={supModal} onClose={() => setSupModal(false)} title={supForm.id ? 'Editar proveedor' : 'Nuevo proveedor'}>
        <form onSubmit={handleSaveSupplier}>
          <Stack gap="sm">
            <TextInput label="Nombre o razón social" required value={supForm.name} onChange={e => { const next = e.currentTarget.value; setSupForm(f => ({ ...f, name: next })); }} />
            <Group grow>
              <TextInput label="RUC" placeholder="Ej. 20123456789" value={supForm.ruc} onChange={e => { const next = e.currentTarget.value; setSupForm(f => ({ ...f, ruc: next })); }} />
              <TextInput label="Rubro" placeholder="Ej. Carnes, Bebidas" value={supForm.category} onChange={e => { const next = e.currentTarget.value; setSupForm(f => ({ ...f, category: next })); }} />
            </Group>
            <TextInput label="Teléfono / contacto" value={supForm.contact} onChange={e => { const next = e.currentTarget.value; setSupForm(f => ({ ...f, contact: next })); }} />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setSupModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={busy}>
                Guardar proveedor
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <Modal opened={purModal} onClose={() => setPurModal(false)} title="Registrar compra de mercadería">
        <form onSubmit={handleSavePurchase}>
          <Stack gap="sm">
            <Select
              label="Proveedor"
              data={['Proveedor directo', ...activeSuppliers.map(s => s.name)]}
              value={purForm.supplier}
              onChange={v => v && setPurForm(f => ({ ...f, supplier: v }))}
              searchable
            />
            <Select
              label="Insumo comprado"
              data={activeIngredients.map(i => ({ value: i.id, label: `${i.name} (${i.unit})` }))}
              value={purForm.ingredientId}
              onChange={v => v && setPurForm(f => ({ ...f, ingredientId: v }))}
              searchable
              allowDeselect={false}
            />
            <TextInput label="N° factura o boleta" required placeholder="Ej. F001-123" value={purForm.doc} onChange={e => { const next = e.currentTarget.value; setPurForm(f => ({ ...f, doc: next })); }} />
            <Group grow>
              <NumberInput label="Cantidad ingresada" min={0.1} decimalScale={2} value={purForm.quantity} onChange={v => setPurForm(f => ({ ...f, quantity: v }))} />
              <NumberInput label="Total pagado (S/)" min={0} decimalScale={2} value={purForm.total} onChange={v => setPurForm(f => ({ ...f, total: v }))} />
            </Group>
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setPurModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={busy} leftSection={<IconPlus size={16} />}>
                Registrar compra
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
