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
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { IconBook, IconExternalLink, IconPencil, IconPlus, IconSearch } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { money } from '../../../public/pos/views.js';
import { EmptyState, ModuleHeader, PosFoodIcon, stationBadgeColor, ToolbarCard } from '../components/PosUi.jsx';

const CAT_OPTIONS = [
  'Hamburguesas',
  'Alitas y Combos',
  'Salchipapas y Broster',
  'Bebidas y Frappes',
  'Cócteles',
];

export function CatalogView() {
  const { catalog, staffArea, refreshCatalog, notify, triggerCue } = usePos();
  const isAdmin = staffArea === 'admin';
  const [catFilter, setCatFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showRetired, setShowRetired] = useState(false);

  const [editModal, setEditModal] = useState(null);
  const [form, setForm] = useState({ name: '', cat: 'Hamburguesas', station: 'COCINA', price: 15, desc: '', retired: false });
  const [saving, setSaving] = useState(false);

  const items = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es');
    return (catalog || []).filter(p => {
      if (!showRetired && p.retired) return false;
      if (catFilter !== 'ALL' && p.cat !== catFilter) return false;
      if (!q) return true;
      return [p.name, p.desc, p.cat].some(v => String(v || '').toLocaleLowerCase('es').includes(q));
    });
  }, [catalog, showRetired, catFilter, search]);

  const activeCount = useMemo(() => (catalog || []).filter(p => !p.retired).length, [catalog]);

  const openModal = product => {
    if (product) {
      setForm({
        id: product.id,
        name: product.name || '',
        cat: product.cat || 'Hamburguesas',
        station: product.station || 'COCINA',
        price: Number(product.price) || 0,
        desc: product.desc || '',
        retired: Boolean(product.retired),
      });
    } else {
      setForm({ id: '', name: '', cat: 'Hamburguesas', station: 'COCINA', price: 15, desc: '', retired: false });
    }
    setEditModal(true);
  };

  const handleSave = async e => {
    e.preventDefault();
    setSaving(true);
    try {
      await posApi.saveCatalogProduct(form.id || null, {
        name: form.name.trim(),
        cat: form.cat,
        station: form.station,
        price: Number(form.price) || 0,
        desc: form.desc.trim(),
        retired: Boolean(form.retired),
      });
      await refreshCatalog();
      triggerCue('action-success');
      notify('Catálogo guardado', form.id ? 'Producto actualizado.' : 'Producto agregado a la carta.', 'teal');
      setEditModal(false);
    } catch (err) {
      triggerCue('error');
      notify('Error al guardar producto', err.message, 'red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Carta"
        subtitle="Precios, ingredientes y disponibilidad en el menú público QR/Delivery"
        meta={
          <Badge variant="light" color="gray" size="sm">
            {activeCount} disponibles
          </Badge>
        }
        actions={
          <>
            <Button
              component="a"
              href="./"
              target="_blank"
              rel="noopener noreferrer"
              variant="default"
              size="sm"
              leftSection={<IconExternalLink size={16} />}
            >
              Ver carta pública
            </Button>
            {isAdmin && (
              <Button size="sm" leftSection={<IconPlus size={16} />} onClick={() => openModal(null)}>
                Nuevo producto
              </Button>
            )}
          </>
        }
      />

      <ToolbarCard>
        <Group justify="space-between" align="center" wrap="wrap" gap="xs">
          <Group gap="xs" wrap="wrap" style={{ flex: '1 1 320px' }}>
            <Select
              data={[{ label: 'Todas las categorías', value: 'ALL' }, ...CAT_OPTIONS.map(c => ({ label: c, value: c }))]}
              value={catFilter}
              onChange={v => setCatFilter(v || 'ALL')}
              w={{ base: '100%', sm: 220 }}
            />
            <TextInput
              leftSection={<IconSearch size={16} />}
              placeholder="Buscar producto..."
              value={search}
              onChange={e => setSearch(e.currentTarget.value)}
              w={{ base: '100%', sm: 250 }}
            />
          </Group>
          {isAdmin && (
            <Switch label="Mostrar ocultos" checked={showRetired} onChange={e => setShowRetired(e.currentTarget.checked)} />
          )}
        </Group>
      </ToolbarCard>

      {items.length === 0 ? (
        <EmptyState
          icon={IconBook}
          title="Sin productos en este filtro"
          description="Ajusta la categoría o el texto de búsqueda para ver los platos disponibles."
        />
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
          {items.map(p => (
            <Card key={p.id} p="md" className="pos-kpi-card" opacity={p.retired ? 0.65 : 1}>
              <Box>
                <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs" mb={8}>
                  <Group gap="xs" align="center" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                    <PosFoodIcon product={p} size={40} />
                    <Box style={{ flex: 1, minWidth: 0 }}>
                      <Text fw={700} size="sm" lh={1.25}>
                        {p.name}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {p.cat}
                      </Text>
                    </Box>
                  </Group>
                  <Badge size="xs" color={stationBadgeColor(p.station)} variant="light" style={{ flexShrink: 0 }} visibleFrom="sm">
                    {p.station}
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed" lineClamp={3}>
                  {p.desc}
                </Text>
              </Box>

              <Box>
                <Divider my="xs" />
                <Group justify="space-between" align="center">
                  <Group gap="xs">
                    <Text size="md" fw={800} className="pos-num pos-accent-text">
                      {money(p.price)}
                    </Text>
                    {p.retired && (
                      <Badge size="xs" color="gray">
                        Oculto
                      </Badge>
                    )}
                  </Group>
                  {isAdmin && (
                    <Button variant="default" size="xs" h={32} leftSection={<IconPencil size={14} />} onClick={() => openModal(p)}>
                      Editar
                    </Button>
                  )}
                </Group>
              </Box>
            </Card>
          ))}
        </SimpleGrid>
      )}

      <Modal opened={Boolean(editModal)} onClose={() => setEditModal(false)} title={form.id ? 'Editar producto' : 'Nuevo producto'}>
        <form onSubmit={handleSave}>
          <Stack gap="sm">
            <TextInput
              label="Nombre del producto"
              required
              value={form.name}
              onChange={e => { const next = e.currentTarget.value; setForm(f => ({ ...f, name: next })); }}
            />
            <Group grow>
              <Select
                label="Categoría"
                data={CAT_OPTIONS}
                value={form.cat}
                onChange={v => v && setForm(f => ({ ...f, cat: v }))}
                allowDeselect={false}
              />
              <SegmentedControl
                mt="md"
                value={form.station}
                onChange={v => setForm(f => ({ ...f, station: v }))}
                data={[
                  { label: 'Cocina', value: 'COCINA' },
                  { label: 'Barra', value: 'BARRA' },
                ]}
              />
            </Group>
            <NumberInput
              label="Precio (S/)"
              min={0}
              max={1000}
              decimalScale={2}
              value={form.price}
              onChange={v => setForm(f => ({ ...f, price: v }))}
            />
            <Textarea
              label="Descripción / Ingredientes"
              rows={3}
              value={form.desc}
              onChange={e => { const next = e.currentTarget.value; setForm(f => ({ ...f, desc: next })); }}
            />
            {form.id && (
              <Switch
                label="Ocultar producto de la carta pública"
                checked={form.retired}
                onChange={e => { const next = e.currentTarget.checked; setForm(f => ({ ...f, retired: next })); }}
              />
            )}
            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={() => setEditModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={saving}>
                Guardar producto
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
