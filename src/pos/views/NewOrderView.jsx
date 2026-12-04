import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Divider,
  Grid,
  Group,
  Modal,
  NumberInput,
  Paper,
  ScrollArea,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconMinus, IconPlus, IconSearch, IconSend, IconShoppingBag, IconToolsKitchen2, IconTrash } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { EXTRAS, WING_FLAVORS, normalizeWingFlavors, noteSauces, noteWithSauces, noteWithoutSauces, productHasFries } from '../../../public/catalog.js';
import { SauceChips } from '../components/SauceChips.jsx';
import { automaticTaperCount, priceOrder } from '../../../public/order-pricing.js';
import { money } from '../../../public/pos/views.js';
import { EmptyState, ModuleHeader, NoteCallout, PosFoodIcon, stationBadgeColor, ToolbarCard } from '../components/PosUi.jsx';

const CATEGORIES = [
  'Todos',
  'Hamburguesas',
  'Alitas y Combos',
  'Salchipapas y Broster',
  'Bebidas y Frappes',
  'Cócteles',
];

export function NewOrderView() {
  const { catalog, syncNow, navigate, setSelectedOrderId, notify, triggerCue } = usePos();
  const [cat, setCat] = useState('Todos');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [channel, setChannel] = useState('MESA');
  const [table, setTable] = useState('Mesa 1');
  const [takeaway, setTakeaway] = useState(false);
  const [manualTapers, setManualTapers] = useState(0);
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Yape');
  const [payRef, setPayRef] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [customProduct, setCustomProduct] = useState(null);
  const [customExtras, setCustomExtras] = useState([]);
  const [customFlavors, setCustomFlavors] = useState([]);
  const [customNote, setCustomNote] = useState('');
  const [customQty, setCustomQty] = useState(1);

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es');
    return (catalog || []).filter(p => {
      if (p.retired) return false;
      if (cat !== 'Todos' && p.cat !== cat) return false;
      if (!q) return true;
      return [p.name, p.desc, p.cat].some(v => String(v || '').toLocaleLowerCase('es').includes(q));
    });
  }, [catalog, cat, search]);

  const cartQtyByMenu = useMemo(() => {
    const map = {};
    for (const item of cart) {
      map[item.menuId] = (map[item.menuId] || 0) + (Number(item.qty) || 0);
    }
    return map;
  }, [cart]);

  const addSimpleItem = product => {
    if (product.flavorsRequired > 0) {
      openCustomize(product);
      return;
    }
    setCart(prev => [
      ...prev,
      {
        menuId: product.id,
        name: product.name,
        unitPrice: Number(product.price) || 0,
        qty: 1,
        extras: [],
        flavors: [],
        fries: productHasFries(product),
        note: '',
      },
    ]);
  };

  const openCustomize = product => {
    setCustomProduct(product);
    setCustomExtras([]);
    setCustomFlavors([]);
    setCustomNote('');
    setCustomQty(1);
  };

  const confirmCustomItem = () => {
    if (!customProduct) return;
    if (customProduct.flavorsRequired > 0 && customFlavors.length !== customProduct.flavorsRequired) {
      notify('Sabores requeridos', `Elige exactamente ${customProduct.flavorsRequired} sabores.`, 'orange');
      return;
    }
    const chosenExtras = EXTRAS.filter(ex => customExtras.includes(ex.id));
    const extrasSum = chosenExtras.reduce((sum, ex) => sum + ex.price, 0);
    setCart(prev => [
      ...prev,
      {
        menuId: customProduct.id,
        name: customProduct.name,
        unitPrice: (Number(customProduct.price) || 0) + extrasSum,
        qty: customQty,
        extras: chosenExtras,
        flavors: customFlavors,
        fries: productHasFries(customProduct),
        note: customNote.trim(),
      },
    ]);
    setCustomProduct(null);
  };

  const autoTapers = automaticTaperCount(cart, { channel, takeaway });
  const totalTapers = autoTapers + Math.max(0, manualTapers);
  const pricing = useMemo(
    () =>
      priceOrder(cart, {
        tapers: totalTapers,
        channel,
        paymentMethod: channel === 'DELIVERY' && payRef.trim() ? paymentMethod : '',
      }),
    [cart, totalTapers, channel, paymentMethod, payRef]
  );

  const handleSubmit = async e => {
    e.preventDefault();
    if (!cart.length) return;
    if (!customer.trim()) {
      notify('Nombre requerido', 'Ingresa el nombre del cliente.', 'red');
      return;
    }
    if (channel === 'DELIVERY') {
      if (!phone.trim()) {
        notify('Teléfono requerido', 'Ingresa el teléfono para Delivery.', 'red');
        return;
      }
      if (!address.trim()) {
        notify('Dirección requerida', 'Ingresa la dirección exacta de entrega.', 'red');
        return;
      }
    }
    setSubmitting(true);
    try {
      const payload = {
        id: crypto.randomUUID(),
        channel,
        table: channel === 'MESA' ? table : '-',
        takeaway: channel === 'MESA' ? takeaway : true,
        manualTapers: Math.max(0, Math.min(99, Number(manualTapers) || 0)),
        customer: customer.trim(),
        phone: channel === 'MESA' ? '' : phone.trim(),
        address: channel === 'DELIVERY' ? address.trim() : '',
        ...(channel === 'DELIVERY' ? { location: { mode: 'manual' } } : {}),
        payRef: channel === 'DELIVERY' ? payRef.trim() : '',
        paymentMethod: channel === 'DELIVERY' && payRef.trim() ? paymentMethod : '',
        note: note.trim(),
        items: cart.map(it => ({
          menuId: it.menuId,
          qty: it.qty,
          note: it.note,
          extras: it.extras.map(ex => ex.id),
          flavors: it.flavors,
        })),
      };
      const res = await posApi.createAdminOrder(payload);
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Pedido creado', `Orden ${res?.order?.code || ''} enviada correctamente.`, 'teal');
      setCart([]);
      setCustomer('');
      setPhone('');
      setAddress('');
      setPayRef('');
      setNote('');
      setManualTapers(0);
      setTakeaway(false);
      if (res?.order?.id) setSelectedOrderId(res.order.id);
      navigate('pedidos');
    } catch (err) {
      triggerCue('error');
      notify('No se pudo crear el pedido', err.message, 'red');
    } finally {
      setSubmitting(false);
    }
  };

  const cartColRef = useRef(null);
  const [cartInView, setCartInView] = useState(false);

  useEffect(() => {
    const el = cartColRef.current;
    if (!el || typeof IntersectionObserver !== 'function') return undefined;
    const obs = new IntersectionObserver(
      entries => setCartInView(Boolean(entries[0]?.isIntersecting)),
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, it) => sum + (Number(it.qty) || 0), 0),
    [cart]
  );

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Nuevo pedido"
        subtitle="Elige platos o bebidas y completa el canal o mesa en la comanda"
      />

      <Grid gutter="md" align="flex-start">
        <Grid.Col span={{ base: 12, md: 7, lg: 8 }}>
          <Stack gap="md">
            <ToolbarCard>
              <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                <ScrollArea type="never" w={{ base: '100%', lg: 'auto' }}>
                  <SegmentedControl
                    value={cat}
                    onChange={setCat}
                    data={CATEGORIES.map(c => ({ label: c, value: c }))}
                  />
                </ScrollArea>
                <TextInput
                  leftSection={<IconSearch size={16} />}
                  placeholder="Buscar plato o bebida..."
                  value={search}
                  onChange={e => setSearch(e.currentTarget.value)}
                  w={{ base: '100%', sm: 260 }}
                />
              </Group>
            </ToolbarCard>

            {visibleProducts.length === 0 ? (
              <EmptyState
                icon={IconToolsKitchen2}
                title="Sin coincidencias"
                description="Prueba con otra categoría o limpia el campo de búsqueda."
              />
            ) : (
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                {visibleProducts.map(product => {
                  const qtyInCart = cartQtyByMenu[product.id] || 0;
                  return (
                    <Card
                      key={product.id}
                      p="md"
                      className="pos-kpi-card"
                      data-tone={qtyInCart > 0 ? 'accent' : undefined}
                    >
                      <Box mb="sm">
                        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs" mb={6}>
                          <Group gap="xs" align="center" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                            <PosFoodIcon product={product} size={38} />
                            <Text fw={700} size="sm" lh={1.25} lineClamp={2}>
                              {product.name}
                            </Text>
                          </Group>
                          <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
                            {qtyInCart > 0 && (
                              <Badge size="xs" color="gray" variant="light">
                                {qtyInCart}×
                              </Badge>
                            )}
                            <Badge size="xs" color={stationBadgeColor(product.station)} variant="light">
                              {product.station}
                            </Badge>
                          </Group>
                        </Group>
                        <Text size="xs" c="dimmed" lineClamp={2}>
                          {product.desc}
                        </Text>
                      </Box>

                      <Box pt="xs" style={{ borderTop: '1px solid var(--pos-border-soft)' }}>
                        <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
                          <Text fw={800} size="md" className="pos-num pos-accent-text" style={{ whiteSpace: 'nowrap' }}>
                            {money(product.price)}
                          </Text>
                          <Group gap={6} wrap="nowrap">
                            <Button variant="default" size="xs" h={34} onClick={() => openCustomize(product)}>
                              Extras
                            </Button>
                            <Button size="xs" h={34} leftSection={<IconPlus size={14} />} onClick={() => addSimpleItem(product)}>
                              Agregar
                            </Button>
                          </Group>
                        </Group>
                      </Box>
                    </Card>
                  );
                })}
              </SimpleGrid>
            )}
          </Stack>
        </Grid.Col>

        <Grid.Col ref={cartColRef} id="pos-neworder-cart" span={{ base: 12, md: 5, lg: 4 }} className="pos-sticky-aside">
          <Card p="md">
            <form onSubmit={handleSubmit}>
              <Stack gap="sm">
                <Group justify="space-between" align="center">
                  <Group gap="xs">
                    <IconShoppingBag size={19} />
                    <Title order={4}>Comanda nueva</Title>
                    {totalItemsCount > 0 && (
                      <Badge size="sm" color="gray" variant="light" className="pos-num">
                        {totalItemsCount}
                      </Badge>
                    )}
                  </Group>
                  {cart.length > 0 && (
                    <Button variant="subtle" color="red" size="xs" onClick={() => setCart([])}>
                      Vaciar
                    </Button>
                  )}
                </Group>

                <SegmentedControl
                  fullWidth
                  value={channel}
                  onChange={setChannel}
                  data={[
                    { label: 'Mesa', value: 'MESA' },
                    { label: 'Para llevar', value: 'RECOJO' },
                    { label: 'Delivery', value: 'DELIVERY' },
                  ]}
                />

                {channel === 'MESA' && (
                  <Group grow align="center">
                    <Select
                      label="Mesa"
                      data={['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6']}
                      value={table}
                      onChange={v => v && setTable(v)}
                      allowDeselect={false}
                    />
                    <Switch
                      mt="md"
                      label="Para llevar"
                      checked={takeaway}
                      onChange={e => setTakeaway(e.currentTarget.checked)}
                    />
                  </Group>
                )}

                <Divider label="Productos seleccionados" labelPosition="left" />

                {cart.length === 0 ? (
                  <Paper p="md" className="pos-surface-subtle" withBorder>
                    <Text size="sm" c="dimmed" ta="center">
                      Agrega productos desde la izquierda para armar el pedido.
                    </Text>
                  </Paper>
                ) : (
                  <Stack gap="xs" mah={240} className="pos-well" style={{ overflowY: 'auto' }}>
                    {cart.map((it, idx) => (
                      <Paper key={`${it.menuId}-${idx}`} p="xs" className="pos-order-item-card" data-tone="accent" withBorder>
                        <Group justify="space-between" wrap="nowrap" align="flex-start" gap="xs">
                          <Box style={{ flex: 1, minWidth: 0 }}>
                            <Text size="xs" fw={700} lh={1.25}>
                              {it.name}
                            </Text>
                            {it.extras?.length > 0 && (
                              <Text size="11px" c="dimmed">
                                + {it.extras.map(ex => ex.name).join(', ')}
                              </Text>
                            )}
                            {it.flavors?.length > 0 && (
                              <Text size="11px" c="dimmed">
                                Sabores: {it.flavors.join(', ')}
                              </Text>
                            )}
                            {it.fries && (
                              <SauceChips
                                value={noteSauces(it.note)}
                                onChange={vals =>
                                  setCart(prev =>
                                    prev.map((row, i) => (i === idx ? { ...row, note: noteWithSauces(row.note, vals) } : row))
                                  )
                                }
                              />
                            )}
                            {(it.fries ? noteWithoutSauces(it.note) : it.note) && (
                              <NoteCallout mt={4}>Nota: {it.fries ? noteWithoutSauces(it.note) : it.note}</NoteCallout>
                            )}
                          </Box>
                          <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
                            <ActionIcon
                              variant="default"
                              size="md"
                              aria-label="Restar unidad"
                              onClick={() =>
                                setCart(prev =>
                                  prev
                                    .map((row, i) => (i === idx ? { ...row, qty: row.qty - 1 } : row))
                                    .filter(row => row.qty > 0)
                                )
                              }
                            >
                              {it.qty <= 1 ? <IconTrash size={14} /> : <IconMinus size={14} />}
                            </ActionIcon>
                            <Text size="sm" fw={700} w={20} ta="center" className="pos-num">
                              {it.qty}
                            </Text>
                            <ActionIcon
                              variant="default"
                              size="md"
                              aria-label="Sumar unidad"
                              onClick={() =>
                                setCart(prev => prev.map((row, i) => (i === idx ? { ...row, qty: row.qty + 1 } : row)))
                              }
                            >
                              <IconPlus size={14} />
                            </ActionIcon>
                          </Group>
                        </Group>
                      </Paper>
                    ))}
                  </Stack>
                )}

                <Divider label="Datos del cliente" labelPosition="left" />

                <TextInput
                  label="Nombre del cliente"
                  required
                  placeholder="Ej. Carlos"
                  value={customer}
                  onChange={e => setCustomer(e.currentTarget.value)}
                />

                {channel !== 'MESA' && (
                  <TextInput
                    label={channel === 'DELIVERY' ? 'Teléfono o WhatsApp (requerido)' : 'Teléfono (opcional)'}
                    required={channel === 'DELIVERY'}
                    placeholder="Ej. 958 123 456"
                    value={phone}
                    onChange={e => setPhone(e.currentTarget.value)}
                  />
                )}

                {channel === 'DELIVERY' && (
                  <>
                    <TextInput
                      label="Dirección exacta"
                      required
                      placeholder="Calle, número, distrito y referencia"
                      value={address}
                      onChange={e => setAddress(e.currentTarget.value)}
                    />
                    <Group grow>
                      <Select
                        label="Método si ya pagó"
                        data={['Yape', 'Plin', 'Tarjeta']}
                        value={paymentMethod}
                        onChange={v => v && setPaymentMethod(v)}
                        allowDeselect={false}
                      />
                      <TextInput
                        label="N° operación (opcional)"
                        placeholder="Ej. 123456"
                        value={payRef}
                        onChange={e => setPayRef(e.currentTarget.value)}
                      />
                    </Group>
                  </>
                )}

                <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
                  <NumberInput
                    label="Táperes adicionales"
                    min={0}
                    max={99}
                    value={manualTapers}
                    onChange={v => setManualTapers(Number(v) || 0)}
                  />
                  <TextInput
                    label="Nota del pedido"
                    placeholder="Ej. Cremas aparte"
                    value={note}
                    onChange={e => setNote(e.currentTarget.value)}
                  />
                </SimpleGrid>

                <Stack gap="sm" className="pos-cart-footer">
                <Paper p="sm" className="pos-cash-expected-card" withBorder>
                  <Group justify="space-between" mb={4}>
                    <Text size="xs" opacity={0.85}>
                      Táperes auto ({autoTapers}) + extras ({manualTapers})
                    </Text>
                    <Text size="xs" fw={700} className="pos-num">
                      {money(totalTapers * 1)}
                    </Text>
                  </Group>
                  <Group justify="space-between" align="baseline">
                    <Text size="sm" fw={700}>
                      Total a cobrar
                    </Text>
                    <Title order={2} fz={24} fw={800} className="pos-num pos-cash-expected-value">
                      {money(pricing.total)}
                    </Title>
                  </Group>
                </Paper>

                <Button
                  type="submit"
                  size="md"
                  h={46}
                  loading={submitting}
                  disabled={!cart.length}
                  leftSection={<IconSend size={17} />}
                >
                  Enviar pedido
                </Button>
                </Stack>
              </Stack>
            </form>
          </Card>
        </Grid.Col>
      </Grid>

      <Modal
        opened={Boolean(customProduct)}
        onClose={() => setCustomProduct(null)}
        title={customProduct ? `${customProduct.name} · ${money(customProduct.price)}` : ''}
      >
        {customProduct && (
          <Stack gap="md">
            <Text size="sm" c="dimmed">
              {customProduct.desc}
            </Text>

            {customProduct.flavorsRequired > 0 && (
              <Box>
                <Text size="sm" fw={700} mb={6}>
                  Elige {customProduct.flavorsRequired} sabores de alitas ({customFlavors.length}/
                  {customProduct.flavorsRequired}) · puedes repetir
                </Text>
                <Stack gap={6}>
                  {WING_FLAVORS.map(fl => {
                    const count = customFlavors.filter(x => x === fl).length;
                    const full = customFlavors.length >= customProduct.flavorsRequired;
                    return (
                      <Group key={fl} justify="space-between" wrap="nowrap" gap="xs">
                        <Text size="sm" fw={count > 0 ? 700 : 500}>
                          {fl}
                        </Text>
                        <Group gap={6} wrap="nowrap">
                          <ActionIcon
                            variant="default"
                            size="md"
                            aria-label={`Quitar ${fl}`}
                            disabled={count === 0}
                            onClick={() =>
                              setCustomFlavors(prev => {
                                const at = prev.lastIndexOf(fl);
                                return at < 0 ? prev : [...prev.slice(0, at), ...prev.slice(at + 1)];
                              })
                            }
                          >
                            <IconMinus size={14} />
                          </ActionIcon>
                          <Text size="sm" fw={700} w={20} ta="center" className="pos-num">
                            {count}
                          </Text>
                          <ActionIcon
                            variant={count > 0 ? 'filled' : 'default'}
                            size="md"
                            aria-label={`Agregar ${fl}`}
                            disabled={full}
                            onClick={() => setCustomFlavors(prev => normalizeWingFlavors([...prev, fl]) || prev)}
                          >
                            <IconPlus size={14} />
                          </ActionIcon>
                        </Group>
                      </Group>
                    );
                  })}
                </Stack>
              </Box>
            )}

            <Box>
              <Text size="sm" fw={700} mb={6}>
                Extras adicionales
              </Text>
              <Checkbox.Group value={customExtras} onChange={setCustomExtras}>
                <Stack gap={6}>
                  {EXTRAS.map(ex => (
                    <Checkbox key={ex.id} value={ex.id} label={`${ex.name} (+${money(ex.price)})`} />
                  ))}
                </Stack>
              </Checkbox.Group>
            </Box>

            <Group grow>
              <NumberInput label="Cantidad" min={1} max={30} value={customQty} onChange={v => setCustomQty(Number(v) || 1)} />
              <TextInput
                label="Nota del plato"
                placeholder="Ej. Sin cebolla"
                value={customNote}
                onChange={e => setCustomNote(e.currentTarget.value)}
              />
            </Group>

            <Group justify="flex-end">
              <Button variant="default" onClick={() => setCustomProduct(null)}>
                Cancelar
              </Button>
              <Button onClick={confirmCustomItem} leftSection={<IconPlus size={16} />}>
                Agregar al pedido
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>

      {totalItemsCount > 0 && !cartInView && (
        <Button
          hiddenFrom="md"
          size="md"
          h={46}
          radius="xl"
          className="pos-mobile-cart-jump"
          leftSection={<IconShoppingBag size={18} />}
          onClick={() => document.getElementById('pos-neworder-cart')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          Ver comanda ({totalItemsCount}) · {money(pricing.total)}
        </Button>
      )}
    </Stack>
  );
}
