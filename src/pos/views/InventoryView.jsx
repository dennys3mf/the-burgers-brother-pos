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
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import {
  IconAdjustments,
  IconAlertTriangle,
  IconClipboardList,
  IconCoins,
  IconPackage,
  IconPencil,
  IconPlus,
  IconSearch,
} from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { filterIngredients, ingredientStatusMeta, money } from '../../../public/pos/views.js';
import { EmptyState, KpiStatCard, ModuleHeader, stationBadgeColor, ToolbarCard } from '../components/PosUi.jsx';

const UNITS = ['und', 'bot', 'g', 'ml', 'porc', 'oz', 'kg', 'lt'];

export function InventoryView() {
  const { state, catalog, syncNow, notify, triggerCue } = usePos();
  const [search, setSearch] = useState('');
  const [station, setStation] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [lifecycle, setLifecycle] = useState('active');
  const [busy, setBusy] = useState(false);

  const [ingModal, setIngModal] = useState(false);
  const [ingForm, setIngForm] = useState({ id: '', name: '', station: 'COCINA', unit: 'und', minStock: 10, cost: 0 });

  const [adjModal, setAdjModal] = useState(false);
  const [adjForm, setAdjForm] = useState({ ingredientId: '', type: 'ENTRADA', quantity: 1, reason: '' });

  const [recipeModal, setRecipeModal] = useState(false);
  const [recipeProdId, setRecipeProdId] = useState('');
  const [recipeIngId, setRecipeIngId] = useState('');
  const [recipeQty, setRecipeQty] = useState(1);

  const ingredients = state.ingredients || [];
  const activeIngredients = useMemo(() => ingredients.filter(i => !i.archivedAt), [ingredients]);
  const filtered = useMemo(
    () => filterIngredients(ingredients, { search, station, status, lifecycle }),
    [ingredients, search, station, status, lifecycle]
  );

  const lowCount = activeIngredients.filter(i => i.stock <= i.minStock).length;
  const valTotal = activeIngredients.reduce((sum, i) => sum + i.stock * i.cost, 0);

  const openIngModal = item => {
    if (item) {
      setIngForm({
        id: item.id,
        name: item.name,
        station: item.station,
        unit: item.unit,
        minStock: Number(item.minStock) || 0,
        cost: Number(item.cost) || 0,
      });
    } else {
      setIngForm({ id: '', name: '', station: 'COCINA', unit: 'und', minStock: 10, cost: 0 });
    }
    setIngModal(true);
  };

  const handleSaveIng = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await posApi.saveIngredient(ingForm.id || null, {
        name: ingForm.name.trim(),
        station: ingForm.station,
        unit: ingForm.unit,
        minStock: Number(ingForm.minStock) || 0,
        cost: Number(ingForm.cost) || 0,
      });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Inventario', ingForm.id ? 'Insumo actualizado.' : 'Insumo registrado.', 'teal');
      setIngModal(false);
    } catch (err) {
      triggerCue('error');
      notify('Error en insumo', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAdjust = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await posApi.adjustStock({
        ingredientId: adjForm.ingredientId,
        type: adjForm.type,
        quantity: Number(adjForm.quantity),
        reason: adjForm.reason.trim(),
      });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Stock ajustado', 'Movimiento guardado en Kardex.', 'teal');
      setAdjModal(false);
    } catch (err) {
      triggerCue('error');
      notify('Error al ajustar', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const openRecipes = () => {
    const firstProd = catalog.find(p => !p.retired);
    const firstIng = activeIngredients[0];
    setRecipeProdId(firstProd?.id || '');
    setRecipeIngId(firstIng?.id || '');
    setRecipeQty(1);
    setRecipeModal(true);
  };

  const handleSaveRecipe = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await posApi.saveRecipeRow({ productId: recipeProdId, ingredientId: recipeIngId, quantity: Number(recipeQty) });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Receta guardada', 'El descuento de ingrediente se actualizó.', 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error en receta', err.message, 'red');
    } finally {
      setBusy(false);
    }
  };

  const currentProd = catalog.find(p => p.id === recipeProdId);
  const currentOverrides = state.recipeQuantities?.[recipeProdId] || {};

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Inventario"
        subtitle="Stock disponible en cocina y barra con descuento automático al aprobar pedidos"
        helpTitle="Inventario de ingredientes e insumos"
        helpText={
          <>
            Aquí ves cuánto stock queda en cocina y barra. El stock baja solo cuando se aprueba un pedido. Si ves algo en
            rojo o naranja, usa <strong>Ajustar stock</strong> o registra una compra en <strong>Proveedores</strong>.
          </>
        }
        actions={
          <>
            <Button variant="default" size="sm" leftSection={<IconPackage size={16} />} onClick={() => openIngModal(null)}>
              Nuevo insumo
            </Button>
            <Button variant="default" size="sm" leftSection={<IconClipboardList size={16} />} disabled={activeIngredients.length === 0} onClick={openRecipes}>
              Recetas por plato
            </Button>
            <Button
              size="sm"
              leftSection={<IconAdjustments size={16} />}
              disabled={activeIngredients.length === 0}
              onClick={() => {
                setAdjForm({ ingredientId: activeIngredients[0]?.id || '', type: 'ENTRADA', quantity: 1, reason: '' });
                setAdjModal(true);
              }}
            >
              Ajustar stock
            </Button>
          </>
        }
      />

      <Grid gutter={{ base: 'sm', sm: 'md' }}>
        <Grid.Col span={{ base: 6, sm: 4 }}>
          <KpiStatCard
            label="Insumos registrados"
            value={activeIngredients.length}
            hint="Activos en almacén"
            icon={IconPackage}
            iconColor="gray"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 4 }}>
          <KpiStatCard
            label="Stock bajo / falta"
            value={lowCount}
            valueColor={lowCount > 0 ? 'orange' : 'teal'}
            hint={lowCount > 0 ? 'Requieren reposición' : 'Todo en nivel óptimo'}
            icon={IconAlertTriangle}
            iconColor={lowCount > 0 ? 'orange' : 'teal'}
            tone={lowCount > 0 ? 'warning' : 'success'}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <KpiStatCard
            label="Valor total del almacén"
            value={money(valTotal)}
            valueColor={valTotal < 0 ? 'red' : 'teal'}
            hint={valTotal < 0 ? 'Regularizar stock negativo' : 'Valorizado a costo unitario'}
            icon={IconCoins}
            iconColor={valTotal < 0 ? 'red' : 'teal'}
            tone={valTotal < 0 ? 'error' : 'success'}
          />
        </Grid.Col>
      </Grid>

      <ToolbarCard>
        <Group gap="xs" wrap="wrap">
          <TextInput
            leftSection={<IconSearch size={16} />}
            placeholder="Buscar insumo o código..."
            value={search}
            onChange={e => setSearch(e.currentTarget.value)}
            w={{ base: '100%', sm: 220 }}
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
            w={{ base: '100%', xs: '48%', sm: 160 }}
            value={status}
            onChange={v => setStatus(v || 'ALL')}
            data={[
              { label: 'Todos estados', value: 'ALL' },
              { label: 'Faltante (<0)', value: 'faltante' },
              { label: 'Stock bajo', value: 'bajo' },
              { label: 'Óptimo', value: 'optimo' },
            ]}
          />
          <Select
            w={{ base: '100%', xs: '100%', sm: 145 }}
            value={lifecycle}
            onChange={v => setLifecycle(v || 'active')}
            data={[
              { label: 'Activos', value: 'active' },
              { label: 'Archivados', value: 'archived' },
              { label: 'Todos', value: 'ALL' },
            ]}
          />
        </Group>
      </ToolbarCard>

      <Card p="md">
        {filtered.length === 0 ? (
          <EmptyState
            icon={IconPackage}
            title="Sin insumos para mostrar"
            description="No hay insumos que coincidan con el filtro aplicado."
          />
        ) : (
          <>
            <Stack hiddenFrom="sm" gap="xs" className="pos-well">
              {filtered.map(item => {
                const st = ingredientStatusMeta(item);
                const badgeColor = st.tone === 'error' ? 'red' : st.tone === 'warning' ? 'orange' : 'teal';
                const dataTone = item.archivedAt ? 'neutral' : st.tone === 'error' ? 'error' : st.tone === 'warning' ? 'warning' : 'success';
                return (
                  <Paper key={item.id} p="sm" withBorder className="pos-order-item-card" data-tone={dataTone}>
                    <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
                      <Box style={{ flex: 1, minWidth: 0 }}>
                        <Group gap={6} mb={2} wrap="wrap">
                          <Text size="xs" c="dimmed" className="pos-mono">
                            {item.code}
                          </Text>
                          <Badge size="xs" variant="light" color={stationBadgeColor(item.station)}>
                            {item.station}
                          </Badge>
                        </Group>
                        <Text size="sm" fw={700} lh={1.25}>
                          {item.name}
                        </Text>
                      </Box>
                      <Box ta="right" style={{ flexShrink: 0 }}>
                        <Text size="md" fw={800} c={item.stock <= item.minStock ? badgeColor : undefined} className="pos-num">
                          {item.stock} {item.unit}
                        </Text>
                        <Text size="xs" c="dimmed" className="pos-num">
                          Mín: {item.minStock} · {money(item.cost)}
                        </Text>
                      </Box>
                    </Group>
                    <Divider my="xs" />
                    <Group justify="space-between" align="center" gap="xs">
                      {item.archivedAt ? (
                        <Badge color="gray" size="sm">
                          Archivado
                        </Badge>
                      ) : (
                        <Badge color={badgeColor} variant="light" size="sm">
                          {st.label}
                        </Badge>
                      )}
                      <Group gap="xs">
                        {item.archivedAt ? (
                          <Button
                            size="xs"
                            variant="default"
                            onClick={async () => {
                              await posApi.restoreIngredient(item.id);
                              await syncNow({ force: true });
                            }}
                          >
                            Restaurar
                          </Button>
                        ) : (
                          <>
                            <Button size="xs" variant="default" leftSection={<IconPencil size={14} />} onClick={() => openIngModal(item)}>
                              Editar
                            </Button>
                            <Button
                              size="xs"
                              variant="subtle"
                              color="red"
                              onClick={async () => {
                                try {
                                  await posApi.archiveIngredient(item.id);
                                  await syncNow({ force: true });
                                } catch (err) {
                                  notify('No se puede archivar', err.message, 'red');
                                }
                              }}
                            >
                              Archivar
                            </Button>
                          </>
                        )}
                      </Group>
                    </Group>
                  </Paper>
                );
              })}
            </Stack>

            <Box visibleFrom="sm">
              <Table.ScrollContainer minWidth={720}>
                <Table highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Código</Table.Th>
                      <Table.Th>Insumo</Table.Th>
                      <Table.Th>Estación</Table.Th>
                      <Table.Th ta="right">Stock actual</Table.Th>
                      <Table.Th ta="right">Mínimo</Table.Th>
                      <Table.Th ta="right">Costo unit.</Table.Th>
                      <Table.Th ta="center">Estado</Table.Th>
                      <Table.Th ta="right">Acciones</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {filtered.map(item => {
                      const st = ingredientStatusMeta(item);
                      const badgeColor = st.tone === 'error' ? 'red' : st.tone === 'warning' ? 'orange' : 'teal';
                      return (
                        <Table.Tr key={item.id}>
                          <Table.Td className="pos-mono">{item.code}</Table.Td>
                          <Table.Td fw={700}>{item.name}</Table.Td>
                          <Table.Td>
                            <Badge variant="light" color={stationBadgeColor(item.station)}>
                              {item.station}
                            </Badge>
                          </Table.Td>
                          <Table.Td ta="right" fw={700} c={item.stock <= item.minStock ? badgeColor : undefined} className="pos-num">
                            {item.stock} {item.unit}
                          </Table.Td>
                          <Table.Td ta="right" c="dimmed" className="pos-num">
                            {item.minStock} {item.unit}
                          </Table.Td>
                          <Table.Td ta="right" className="pos-num">
                            {money(item.cost)}
                          </Table.Td>
                          <Table.Td ta="center">
                            {item.archivedAt ? (
                              <Badge color="gray">Archivado</Badge>
                            ) : (
                              <Badge color={badgeColor} variant="light">
                                {st.label}
                              </Badge>
                            )}
                          </Table.Td>
                          <Table.Td ta="right">
                            <Group justify="flex-end" gap={6}>
                              {item.archivedAt ? (
                                <Button
                                  size="xs"
                                  variant="default"
                                  onClick={async () => {
                                    await posApi.restoreIngredient(item.id);
                                    await syncNow({ force: true });
                                  }}
                                >
                                  Restaurar
                                </Button>
                              ) : (
                                <>
                                  <Button size="xs" variant="default" leftSection={<IconPencil size={14} />} onClick={() => openIngModal(item)}>
                                    Editar
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="subtle"
                                    color="red"
                                    onClick={async () => {
                                      try {
                                        await posApi.archiveIngredient(item.id);
                                        await syncNow({ force: true });
                                      } catch (err) {
                                        notify('No se puede archivar', err.message, 'red');
                                      }
                                    }}
                                  >
                                    Archivar
                                  </Button>
                                </>
                              )}
                            </Group>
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

      <Modal opened={ingModal} onClose={() => setIngModal(false)} title={ingForm.id ? 'Editar insumo' : 'Nuevo insumo'}>
        <form onSubmit={handleSaveIng}>
          <Stack gap="sm">
            <TextInput label="Nombre del insumo" required value={ingForm.name} onChange={e => setIngForm(f => ({ ...f, name: e.currentTarget.value }))} />
            <Group grow>
              <SegmentedControl
                value={ingForm.station}
                onChange={v => setIngForm(f => ({ ...f, station: v }))}
                data={[
                  { label: 'Cocina', value: 'COCINA' },
                  { label: 'Barra', value: 'BARRA' },
                ]}
              />
              <Select label="Unidad" data={UNITS} value={ingForm.unit} onChange={v => v && setIngForm(f => ({ ...f, unit: v }))} allowDeselect={false} />
            </Group>
            <Group grow>
              <NumberInput label="Stock mínimo" min={0} decimalScale={2} value={ingForm.minStock} onChange={v => setIngForm(f => ({ ...f, minStock: Number(v) || 0 }))} />
              <NumberInput label="Costo unitario (S/)" min={0} decimalScale={2} value={ingForm.cost} onChange={v => setIngForm(f => ({ ...f, cost: Number(v) || 0 }))} />
            </Group>
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setIngModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={busy}>
                Guardar
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <Modal opened={adjModal} onClose={() => setAdjModal(false)} title="Ajustar stock manual">
        <form onSubmit={handleSaveAdjust}>
          <Stack gap="sm">
            <Select
              label="Insumo"
              data={activeIngredients.map(i => ({ value: i.id, label: `${i.name} (${i.stock} ${i.unit})` }))}
              value={adjForm.ingredientId}
              onChange={v => v && setAdjForm(f => ({ ...f, ingredientId: v }))}
              searchable
              allowDeselect={false}
            />
            <Select
              label="Tipo de ajuste"
              data={[
                { label: 'Entrada (+ suma al stock)', value: 'ENTRADA' },
                { label: 'Salida (- resta del stock)', value: 'SALIDA' },
                { label: 'Merma (- producto malogrado)', value: 'MERMA' },
                { label: 'Conteo físico (reemplaza stock exacto)', value: 'CONTEO' },
              ]}
              value={adjForm.type}
              onChange={v => v && setAdjForm(f => ({ ...f, type: v }))}
              allowDeselect={false}
            />
            <NumberInput label="Cantidad" min={0} decimalScale={3} value={adjForm.quantity} onChange={v => setAdjForm(f => ({ ...f, quantity: Number(v) || 0 }))} />
            <TextInput label="Motivo" required placeholder="Ej. Inventario semanal" value={adjForm.reason} onChange={e => setAdjForm(f => ({ ...f, reason: e.currentTarget.value }))} />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setAdjModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={busy}>
                Aplicar ajuste
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      <Modal opened={recipeModal} onClose={() => setRecipeModal(false)} title="Recetas por plato">
        <form onSubmit={handleSaveRecipe}>
          <Stack gap="sm">
            <Select
              label="Producto de la carta"
              data={catalog.filter(p => !p.retired).map(p => ({ value: p.id, label: p.name }))}
              value={recipeProdId}
              onChange={v => v && setRecipeProdId(v)}
              searchable
              allowDeselect={false}
            />
            {currentProd && (
              <Paper p="xs" className="pos-surface-subtle" withBorder>
                <Text size="xs" fw={700} mb={4}>
                  Insumos actuales de {currentProd.name}:
                </Text>
                {(currentProd.recipe || []).map(r => {
                  const ing = ingredients.find(i => i.id === r.id);
                  const qty = currentOverrides[r.id] ?? r.qty;
                  return (
                    <Text key={r.id} size="xs">
                      • {ing?.name || r.id}: {qty} {ing?.unit || ''}
                    </Text>
                  );
                })}
              </Paper>
            )}
            <Select
              label="Insumo a modificar / agregar"
              data={activeIngredients.map(i => ({ value: i.id, label: `${i.name} (${i.unit})` }))}
              value={recipeIngId}
              onChange={v => v && setRecipeIngId(v)}
              searchable
              allowDeselect={false}
            />
            <NumberInput label="Cantidad por plato (0 para quitar)" min={0} decimalScale={3} value={recipeQty} onChange={v => setRecipeQty(Number(v) || 0)} />
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setRecipeModal(false)}>
                Cerrar
              </Button>
              <Button type="submit" loading={busy} leftSection={<IconPlus size={16} />}>
                Guardar receta
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
