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
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { IconAdjustmentsHorizontal, IconCash, IconClockHour4, IconMinus, IconPlus, IconSearch, IconSend, IconShoppingBag, IconToolsKitchen2, IconTrash } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { EXTRAS, WING_FLAVORS, formatWingFlavors, normalizeWingFlavors, noteSauces, noteWithSauces, noteWithoutSauces, productHasFries } from '../../../public/catalog.js';
import { SauceChips } from '../components/SauceChips.jsx';
import { packedTaperCount, priceOrder } from '../../../public/order-pricing.js';
import { money } from '../../../public/pos/views.js';
import { EmptyState, ModuleHeader, NoteCallout } from '../components/PosUi.jsx';
import { ProductArt } from '../components/ProductArt.jsx';

// Short labels for the category pills and group titles; unknown categories show their own name.
const CATEGORY_LABELS = {
  Hamburguesas: 'Hamburguesas',
  'Alitas y Combos': 'Alitas y combos',
  'Salchipapas y Broster': 'Salchipapas',
  'Bebidas y Frappes': 'Bebidas',
  'Cocteles (Barra)': 'Cócteles',
};
// Each order type keeps its own color so the selected one reads at a glance.
const CHANNEL_COLOR = { MESA: 'brandGold', RECOJO: 'teal', DELIVERY: 'grape', RAPPI: 'orange' };
const categoryLabel = c => (c === 'Todos' ? 'Todos' : CATEGORY_LABELS[c] || c);

export function NewOrderView({ onOpenCollectFinish }) {
  const { catalog, syncNow, refreshAfterWrite, navigate, setSelectedOrderId, notify, triggerCue, kitchenScreen, autoPrint } = usePos();
  // Modo simple (sin cocina): the counter charges right here; Delivery keeps its own flow.
  const simple = !kitchenScreen;
  const [showOtherChannels, setShowOtherChannels] = useState(false);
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
  const [customSauces, setCustomSauces] = useState([]);
  const [customQty, setCustomQty] = useState(1);

  const [showNote, setShowNote] = useState(false);
  const [showTapers, setShowTapers] = useState(false);
  const [openSauces, setOpenSauces] = useState(null);

  // Categories come from the catalog itself, in menu order, so new ones appear without code changes.
  const categories = useMemo(() => {
    const seen = [];
    for (const p of catalog || []) if (!p.retired && p.cat && !seen.includes(p.cat)) seen.push(p.cat);
    return ['Todos', ...seen];
  }, [catalog]);

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es');
    return (catalog || []).filter(p => {
      if (p.retired) return false;
      if (cat !== 'Todos' && p.cat !== cat) return false;
      if (!q) return true;
      return [p.name, p.desc, p.cat].some(v => String(v || '').toLocaleLowerCase('es').includes(q));
    });
  }, [catalog, cat, search]);

  const visibleGroups = useMemo(() => {
    const groups = [];
    for (const p of visibleProducts) {
      let g = groups.find(x => x.cat === p.cat);
      if (!g) groups.push((g = { cat: p.cat, items: [] }));
      g.items.push(p);
    }
    return groups;
  }, [visibleProducts]);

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
    // Products with fries open their cremas in the comanda right away, so they are not forgotten.
    if (productHasFries(product)) {
      const at = cart.findIndex(
        row => row.menuId === product.id && !row.extras.length && !row.flavors.length && !row.note && !row.takeaway
      );
      setOpenSauces(at >= 0 ? at : cart.length);
    }
    setCart(prev => {
      // Tapping the same product again adds a unit to its plain line instead of a new identical line.
      const at = prev.findIndex(
        row => row.menuId === product.id && !row.extras.length && !row.flavors.length && !row.note && !row.takeaway
      );
      if (at >= 0) return prev.map((row, i) => (i === at ? { ...row, qty: row.qty + 1 } : row));
      return [
      ...prev,
      {
        menuId: product.id,
        name: product.name,
        unitPrice: Number(product.price) || 0,
        qty: 1,
        extras: [],
        flavors: [],
        fries: productHasFries(product),
        // The station decides the automatic tápers (one per kitchen unit), as on the server.
        station: product.station,
        note: '',
      },
      ];
    });
  };

  const openCustomize = product => {
    setCustomProduct(product);
    setCustomExtras([]);
    setCustomFlavors([]);
    setCustomNote('');
    setCustomSauces([]);
    setCustomQty(1);
  };

  const confirmCustomItem = () => {
    if (!customProduct) return;
    if (customProduct.flavorsRequired > 0 && customFlavors.length !== customProduct.flavorsRequired) {
      notify('Sabores requeridos', `Reparte las ${customProduct.flavorsRequired} alitas entre los sabores.`, 'orange');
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
        station: customProduct.station,
        note: productHasFries(customProduct) ? noteWithSauces(customNote.trim(), customSauces) : customNote.trim(),
      },
    ]);
    setCustomProduct(null);
  };

  // "Rappi" is a counter pickup (RECOJO) marked for Rappi: the server skips automatic tápers.
  const isRappi = channel === 'RAPPI';
  const apiChannel = isRappi ? 'RECOJO' : channel;
  // Same rule as the server: automatic tápers for Delivery, Recoger or Mesa packed to go,
  // and in a Mesa order only for the dishes marked «Para llevar».
  const lineTakeaway = channel === 'MESA' && !takeaway;
  const autoTapers = isRappi ? 0 : packedTaperCount(lineTakeaway ? cart : cart.map(({ takeaway: _t, ...it }) => it), { packAll: !lineTakeaway });
  const toGoLines = lineTakeaway ? cart.filter(it => it.takeaway).length : 0;
  const totalTapers = autoTapers + Math.max(0, manualTapers);
  const pricing = useMemo(
    () =>
      priceOrder(cart, {
        tapers: totalTapers,
        channel: apiChannel,
        paymentMethod: channel === 'DELIVERY' && payRef.trim() ? paymentMethod : '',
      }),
    [cart, totalTapers, apiChannel, channel, paymentMethod, payRef]
  );

  // Modo simple: Mesa and Para llevar do not need a name; the ticket shows the table or «Para llevar».
  const customerOptional = simple && (channel === 'MESA' || channel === 'RECOJO');
  const quickCharge = simple && channel !== 'DELIVERY';
  const customerName = () => customer.trim() || (customerOptional ? (channel === 'MESA' ? table : 'Para llevar') : '');

  // "submit" = Enviar pedido (kitchen flow, Delivery); "charge" = Cobrar now; "later" = Cobrar después.
  const submitMode = useRef('submit');

  const handleSubmit = async e => {
    e.preventDefault();
    if (!cart.length) return;
    // Enter in a field counts as «Cobrar»: the payment dialog can still be closed to charge later.
    const mode = quickCharge ? (submitMode.current === 'later' ? 'later' : 'charge') : 'submit';
    submitMode.current = 'submit';
    if (!customerName()) {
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
        channel: apiChannel,
        ...(isRappi ? { partner: 'RAPPI' } : {}),
        table: channel === 'MESA' ? table : '-',
        takeaway: channel === 'MESA' ? takeaway : true,
        manualTapers: Math.max(0, Math.min(99, Number(manualTapers) || 0)),
        customer: customerName(),
        phone: channel === 'MESA' || isRappi ? '' : phone.trim(),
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
          ...(lineTakeaway && it.takeaway ? { takeaway: true } : {}),
        })),
      };
      const res = await posApi.createAdminOrder(payload);
      let approved = null;
      if (mode !== 'submit' && res?.order?.id) {
        // Same approval as «Proceder e imprimir» in Pedidos: discounts stock and the comanda goes to the chef.
        try {
          approved = (await posApi.approveOrder(res.order.id, { verifiedPayment: false }))?.order || null;
        } catch (err) {
          refreshAfterWrite();
          triggerCue('error');
          notify('Pedido guardado sin comanda', `${res.order.code}: ${err.message} Termínalo desde Pedidos.`, 'red');
          setSelectedOrderId(res.order.id);
          navigate('pedidos');
          return;
        }
      }
      refreshAfterWrite(approved || res?.order);
      triggerCue('action-success');
      if (approved) {
        autoPrint(approved, 'comanda');
        if (mode === 'charge') onOpenCollectFinish?.(approved);
        else notify('Pedido por cobrar', `${approved.code} quedó en Pedidos. Se imprimió la comanda.`, 'teal');
      } else {
        notify('Pedido creado', `Orden ${res?.order?.code || ''} enviada correctamente.`, 'teal');
      }
      setCart([]);
      setCustomer('');
      setPhone('');
      setAddress('');
      setPayRef('');
      setNote('');
      setManualTapers(0);
      setShowNote(false);
      setShowTapers(false);
      setTakeaway(false);
      if (res?.order?.id) setSelectedOrderId(res.order.id);
      // Modo simple stays on Nuevo pedido, ready for the next customer.
      if (!approved) navigate('pedidos');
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

  const cartItemsBlock =
    cart.length === 0 ? (
      <Text size="sm" c="dimmed" py="sm">
        Toca un producto para agregarlo.
      </Text>
    ) : (
      <Stack gap={0} className="pos-cart-lines">
        {cart.map((it, idx) => (
          <Box key={`${it.menuId}-${idx}`} className="pos-cart-line">
            <Group justify="space-between" wrap="nowrap" align="flex-start" gap="xs">
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" fw={700} lh={1.25}>
                  {it.name}
                </Text>
                {it.extras?.length > 0 && (
                  <Text size="xs" c="dimmed">
                    + {it.extras.map(ex => ex.name).join(', ')}
                  </Text>
                )}
                {it.flavors?.length > 0 && (
                  <Text size="xs" c="dimmed">
                    Sabores: {formatWingFlavors(it.flavors)}
                  </Text>
                )}
                {it.fries && openSauces !== idx && noteSauces(it.note).length > 0 && (
                  // Full list on its own line so it wraps instead of being cut inside the button.
                  <Text size="xs" c="dimmed">
                    Cremas: {noteSauces(it.note).join(', ')}
                  </Text>
                )}
              </Box>
              {lineTakeaway && it.takeaway && (
                <Badge color="teal" variant="light" size="sm" style={{ flexShrink: 0 }}>
                  Para llevar
                </Badge>
              )}
              <Text size="sm" fw={700} className="pos-num" style={{ whiteSpace: 'nowrap' }}>
                {money(it.unitPrice * it.qty)}
              </Text>
            </Group>
            {it.fries && openSauces === idx && (
              <SauceChips
                value={noteSauces(it.note)}
                onChange={vals =>
                  setCart(prev => prev.map((row, i) => (i === idx ? { ...row, note: noteWithSauces(row.note, vals) } : row)))
                }
              />
            )}
            {(it.fries ? noteWithoutSauces(it.note) : it.note) && (
              <NoteCallout mt={4}>Nota: {it.fries ? noteWithoutSauces(it.note) : it.note}</NoteCallout>
            )}
            <Group gap={6} wrap="nowrap" mt={6}>
              <ActionIcon
                variant="default"
                size={40}
                aria-label={it.qty <= 1 ? `Quitar ${it.name}` : `Restar una unidad de ${it.name}`}
                onClick={() =>
                  setCart(prev =>
                    prev.map((row, i) => (i === idx ? { ...row, qty: row.qty - 1 } : row)).filter(row => row.qty > 0)
                  )
                }
              >
                {it.qty <= 1 ? <IconTrash size={16} /> : <IconMinus size={16} />}
              </ActionIcon>
              <Text size="sm" fw={700} w={24} ta="center" className="pos-num">
                {it.qty}
              </Text>
              <ActionIcon
                variant="default"
                size={40}
                aria-label={`Sumar una unidad de ${it.name}`}
                onClick={() => setCart(prev => prev.map((row, i) => (i === idx ? { ...row, qty: row.qty + 1 } : row)))}
              >
                <IconPlus size={16} />
              </ActionIcon>
              {lineTakeaway && (
                // Mesa order: this dish goes packed while the rest is served at the table.
                <Button
                  variant={it.takeaway ? 'filled' : 'default'}
                  color={it.takeaway ? 'teal' : 'gray'}
                  size="sm"
                  h={40}
                  px={10}
                  ml="auto"
                  leftSection={<IconShoppingBag size={14} />}
                  aria-pressed={Boolean(it.takeaway)}
                  aria-label={`${it.name}: para llevar`}
                  onClick={() => setCart(prev => prev.map((row, i) => (i === idx ? { ...row, takeaway: !row.takeaway } : row)))}
                >
                  Llevar
                </Button>
              )}
              {it.fries && (
                // Free sauces stay one tap away instead of filling every line.
                <Button
                  variant={openSauces === idx ? 'subtle' : noteSauces(it.note).length ? 'light' : 'default'}
                  color={noteSauces(it.note).length || openSauces === idx ? 'orange' : 'gray'}
                  size="sm"
                  h={40}
                  ml={lineTakeaway ? undefined : 'auto'}
                  px={10}
                  leftSection={openSauces === idx || noteSauces(it.note).length ? null : <IconPlus size={14} />}
                  aria-expanded={openSauces === idx}
                  onClick={() => setOpenSauces(cur => (cur === idx ? null : idx))}
                  aria-label={
                    openSauces === idx
                      ? undefined
                      : noteSauces(it.note).length
                      ? `Cambiar cremas: ${noteSauces(it.note).join(', ')}`
                      : undefined
                  }
                >
                  {openSauces === idx
                    ? 'Listo'
                    : noteSauces(it.note).length
                    ? `Cremas (${noteSauces(it.note).length})`
                    : 'Cremas'}
                </Button>
              )}
            </Group>
          </Box>
        ))}
      </Stack>
    );

  return (
    <Box className="pos-neworder">
      <section className="pos-neworder-catalog" aria-label="Catálogo">
        <Stack gap="sm" className="pos-neworder-catalog-head">
          <ModuleHeader title="Nuevo pedido" />
          <TextInput
            leftSection={<IconSearch size={16} />}
            placeholder="Buscar producto..."
            aria-label="Buscar producto"
            value={search}
            onChange={e => setSearch(e.currentTarget.value)}
            size="md"
          />
          <div className="pos-category-pills" role="group" aria-label="Categorías">
            {categories.map(c => (
              <Button
                key={c}
                size="sm"
                h={40}
                radius="md"
                variant={cat === c ? 'filled' : 'default'}
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
              >
                {categoryLabel(c)}
              </Button>
            ))}
          </div>
        </Stack>

        <div className="pos-neworder-catalog-scroll">
          {visibleGroups.length === 0 ? (
            <EmptyState
              icon={IconToolsKitchen2}
              title="Sin coincidencias"
              description="Prueba con otra categoría o limpia el campo de búsqueda."
            />
          ) : (
            visibleGroups.map(group => (
              <section key={group.cat} className="pos-product-group" aria-label={categoryLabel(group.cat)}>
                <Text component="h2" size="md" fw={750} className="pos-product-group-title">
                  {categoryLabel(group.cat)}
                </Text>
                <div className="pos-product-grid">
                  {group.items.map(product => {
                    const qtyInCart = cartQtyByMenu[product.id] || 0;
                    return (
                      <div key={product.id} className="pos-product-tile" data-in-cart={qtyInCart > 0 ? 'true' : undefined}>
                        {/* The whole tile adds the product; products with required flavors open their chooser first. */}
                        <UnstyledButton
                          className="pos-product-tile-hit"
                          onClick={() => addSimpleItem(product)}
                          aria-label={`Agregar ${product.name}, ${money(product.price)}${
                            product.flavorsRequired > 0 ? `, reparte ${product.flavorsRequired} alitas entre los sabores` : ''
                          }`}
                        >
                          <ProductArt product={product} height={64} />
                          <Text size="sm" fw={700} lh={1.2} ta="center" lineClamp={2} className="pos-product-tile-name">
                            {product.name}
                          </Text>
                          <Text size="sm" c="dimmed" className="pos-num">
                            {money(product.price)}
                          </Text>
                        </UnstyledButton>
                        {qtyInCart > 0 && (
                          <span className="pos-product-tile-qty pos-num" aria-label={`${qtyInCart} en la comanda`}>
                            {qtyInCart}
                          </span>
                        )}
                        <ActionIcon
                          className="pos-product-tile-more"
                          variant="subtle"
                          color="gray"
                          size={44}
                          aria-label={`Extras y nota para ${product.name}`}
                          onClick={() => openCustomize(product)}
                        >
                          <IconAdjustmentsHorizontal size={18} />
                        </ActionIcon>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </section>

      <aside ref={cartColRef} id="pos-neworder-cart" className="pos-neworder-cart" aria-label="Comanda">
        <form onSubmit={handleSubmit} className="pos-cart-form">
          <Stack gap="sm" className="pos-cart-head">
            <Group justify="space-between" align="center" wrap="nowrap">
              <Group gap="xs" wrap="nowrap">
                <Title order={2} fz={20} fw={800}>
                  Comanda
                </Title>
                {totalItemsCount > 0 && (
                  <Badge size="md" color="gray" variant="light" className="pos-num">
                    {totalItemsCount}
                  </Badge>
                )}
              </Group>
              {cart.length > 0 && (
                <Button variant="subtle" color="red" size="sm" onClick={() => setCart([])}>
                  Vaciar
                </Button>
              )}
            </Group>

            {/* Recoger = pickup order without table. "Empacar" keeps the table but packs it to go (adds tápers).
                Modo simple shows only the counter channels; Delivery and Rappi stay one tap away. */}
            {simple && !showOtherChannels && (channel === 'MESA' || channel === 'RECOJO') ? (
              <SegmentedControl
                fullWidth
                color={CHANNEL_COLOR[channel]}
                className="pos-channel-picker"
                data-channel={channel}
                value={channel}
                onChange={v => (v === 'OTROS' ? setShowOtherChannels(true) : setChannel(v))}
                data={[
                  { label: 'Mesa', value: 'MESA' },
                  { label: 'Para llevar', value: 'RECOJO' },
                  { label: 'Delivery / Rappi', value: 'OTROS' },
                ]}
              />
            ) : (
            <SegmentedControl
              fullWidth
              color={CHANNEL_COLOR[channel]}
              className="pos-channel-picker"
                data-channel={channel}
              value={channel}
              onChange={setChannel}
              data={[
                { label: 'Mesa', value: 'MESA' },
                { label: simple ? 'Para llevar' : 'Recoger', value: 'RECOJO' },
                { label: 'Delivery', value: 'DELIVERY' },
                { label: 'Rappi', value: 'RAPPI' },
              ]}
            />
            )}

            {channel === 'MESA' && simple && (
              // Modo simple: the tables are big buttons, one tap instead of opening a list.
              <Stack gap={8}>
                <Box className="pos-cart-zone" data-zone="mesa">
                  <Text className="pos-cart-zone-label">Mesa</Text>
                  <SegmentedControl
                    fullWidth
                    aria-label="Mesa"
                    color="brandGold"
                    value={table}
                    onChange={setTable}
                    data={['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6'].map(t => ({ label: t.replace('Mesa ', 'M'), value: t }))}
                    className="pos-table-picker"
                  />
                </Box>
                <Box className="pos-cart-zone" data-zone="pack" data-on={takeaway ? 'true' : undefined}>
                  <Group justify="space-between" wrap="nowrap" gap="xs">
                    <Switch
                      size="md"
                      color="teal"
                      label="Empacar para llevar"
                      checked={takeaway}
                      onChange={e => setTakeaway(e.currentTarget.checked)}
                    />
                    {(takeaway || toGoLines > 0) && autoTapers > 0 && (
                      <Badge color="teal" variant="filled" size="md" className="pos-num">
                        +{autoTapers} {autoTapers === 1 ? 'táper' : 'táperes'}
                      </Badge>
                    )}
                  </Group>
                  {!takeaway && cart.length > 0 && (
                    <Text size="xs" c="dimmed" mt={4}>
                      {toGoLines > 0
                        ? `${toGoLines} ${toGoLines === 1 ? 'plato va' : 'platos van'} para llevar, el resto a la mesa.`
                        : '¿Solo algunos platos? Toca «Llevar» en cada uno.'}
                    </Text>
                  )}
                </Box>
              </Stack>
            )}
            {channel === 'MESA' && !simple && (
              <Group grow align="center" wrap="nowrap">
                <Select
                  aria-label="Mesa"
                  data={['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6']}
                  value={table}
                  onChange={v => v && setTable(v)}
                  allowDeselect={false}
                />
                <Switch label="Empacar para llevar" checked={takeaway} onChange={e => setTakeaway(e.currentTarget.checked)} />
              </Group>
            )}
          </Stack>

          <div className="pos-cart-body">
            {cartItemsBlock}

            <Stack gap="sm" mt="sm">
              <TextInput
                label={isRappi ? 'Pedido Rappi' : customerOptional ? 'Cliente (opcional)' : 'Cliente'}
                required={!customerOptional}
                placeholder={
                  isRappi
                    ? 'Código o nombre del pedido en Rappi'
                    : customerOptional
                    ? `Si lo dejas vacío: «${channel === 'MESA' ? table : 'Para llevar'}»`
                    : 'Nombre'
                }
                value={customer}
                onChange={e => setCustomer(e.currentTarget.value)}
              />

              {channel !== 'MESA' && !isRappi && !(simple && channel === 'RECOJO') && (
                <TextInput
                  label={channel === 'DELIVERY' ? 'Teléfono o WhatsApp' : 'Teléfono (opcional)'}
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
                  <Group grow wrap="nowrap">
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

              {showNote || note ? (
                <TextInput
                  label="Nota del pedido"
                  placeholder="Ej. Cremas aparte"
                  value={note}
                  onChange={e => setNote(e.currentTarget.value)}
                  autoFocus={showNote && !note}
                />
              ) : null}
              {showTapers || manualTapers > 0 ? (
                <NumberInput
                  label="Táperes adicionales"
                  min={0}
                  max={99}
                  value={manualTapers}
                  onChange={v => setManualTapers(Number(v) || 0)}
                />
              ) : null}
              {!(showNote || note) || !(showTapers || manualTapers > 0) ? (
                <Group gap="xs">
                  {!(showNote || note) && (
                    <Button variant="subtle" color="gray" size="sm" h={40} leftSection={<IconPlus size={14} />} onClick={() => setShowNote(true)}>
                      Nota
                    </Button>
                  )}
                  {!(showTapers || manualTapers > 0) && (
                    <Button variant="subtle" color="gray" size="sm" h={40} leftSection={<IconPlus size={14} />} onClick={() => setShowTapers(true)}>
                      Táper
                    </Button>
                  )}
                </Group>
              ) : null}
            </Stack>
          </div>

          <Stack gap="xs" className="pos-cart-foot">
            {totalTapers > 0 && (
              <Group justify="space-between">
                <Text size="xs" c="dimmed">
                  Táperes ({autoTapers} auto + {manualTapers})
                </Text>
                <Text size="xs" c="dimmed" className="pos-num">
                  {money(totalTapers * 1)}
                </Text>
              </Group>
            )}
            <Group justify="space-between" align="baseline">
              <Text size="sm" fw={700}>
                Total
              </Text>
              <Text fz={24} fw={800} className="pos-num">
                {money(pricing.total)}
              </Text>
            </Group>
            {quickCharge ? (
              <>
                <Button
                  type="submit"
                  color="teal"
                  size="md"
                  h={52}
                  loading={submitting}
                  disabled={!cart.length}
                  leftSection={<IconCash size={18} />}
                  onClick={() => {
                    submitMode.current = 'charge';
                  }}
                >
                  Cobrar {money(pricing.total)}
                </Button>
                <Button
                  type="submit"
                  variant="default"
                  h={44}
                  disabled={!cart.length || submitting}
                  leftSection={<IconClockHour4 size={16} />}
                  onClick={() => {
                    submitMode.current = 'later';
                  }}
                >
                  Cobrar después
                </Button>
                <Text size="xs" c="dimmed" ta="center">
                  Las dos imprimen la comanda para el chef.
                </Text>
              </>
            ) : (
            <Button type="submit" size="md" h={52} loading={submitting} disabled={!cart.length} leftSection={<IconSend size={17} />}>
              Enviar pedido
            </Button>
            )}
          </Stack>
        </form>
      </aside>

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
                  Reparte {customProduct.flavorsRequired} alitas entre los sabores ({customFlavors.length}/
                  {customProduct.flavorsRequired})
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

            {productHasFries(customProduct) && (
              <Box>
                <Text size="sm" fw={700}>
                  Cremas para las papas
                </Text>
                <SauceChips value={customSauces} onChange={setCustomSauces} mt={4} showLabel={false} />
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
          h={52}
          className="pos-mobile-cart-jump"
          onClick={() => document.getElementById('pos-neworder-cart')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          <Group justify="space-between" wrap="nowrap" w="100%" gap="sm">
            <Group gap={8} wrap="nowrap">
              <IconShoppingBag size={18} />
              <span>Ver comanda ({totalItemsCount})</span>
            </Group>
            <span className="pos-num">{money(pricing.total)}</span>
          </Group>
        </Button>
      )}
    </Box>
  );
}
