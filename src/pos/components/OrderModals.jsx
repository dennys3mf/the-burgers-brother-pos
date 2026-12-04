import React, { useEffect, useMemo, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Code,
  Divider,
  Group,
  Modal,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core';
import { IconCheck, IconDownload, IconMinus, IconPlus, IconPrinter, IconTrash } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import {
  buildThermalPreviewText,
  downloadOrderPdf,
  printBrowserHtml,
  printOrderWithBixolon,
} from '../services/printing.js';
import { escapeHtml, money } from '../../../public/pos/views.js';
import { priceOrder } from '../../../public/order-pricing.js';
import { NoteCallout } from './PosUi.jsx';
import { SauceChips } from './SauceChips.jsx';
import { noteSauces, noteWithSauces, noteWithoutSauces, productHasFries } from '../../../public/catalog.js';

export function PrintOrderModal() {
  const { printOrder, setPrintOrder, bixolonConfig, notify, triggerCue } = usePos();
  const [tab, setTab] = useState('comanda');
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!printOrder) return;
    setTab(printOrder.boletaNum ? 'boleta' : 'comanda');
  }, [printOrder]);

  const previewText = useMemo(() => buildThermalPreviewText(printOrder, tab), [printOrder, tab]);

  if (!printOrder) return null;

  const handleThermal = async () => {
    setPrinting(true);
    try {
      await printOrderWithBixolon(printOrder, tab, bixolonConfig);
      triggerCue('action-success');
      notify('Impresora BIXOLON', `Se envió ${tab} de ${printOrder.code}.`, 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error de impresión', err.message || 'Verifica BIXOLON WebPrintSDK.', 'red');
    } finally {
      setPrinting(false);
    }
  };

  const handleBrowserPrint = () => {
    printBrowserHtml(`<pre style="white-space:pre-wrap;font-size:12px;">${escapeHtml(previewText)}</pre>`);
  };

  const handleDownloadPdf = async () => {
    try {
      await downloadOrderPdf(printOrder);
      notify('PDF generado', `Boleta / ticket de ${printOrder.code} descargado.`, 'teal');
    } catch (err) {
      notify('Error al generar PDF', err.message, 'red');
    }
  };

  return (
    <Modal
      opened={Boolean(printOrder)}
      onClose={() => setPrintOrder(null)}
      title={`Comprobante · ${printOrder.code}${printOrder.boletaNum ? ` (${printOrder.boletaNum})` : ''}`}
      size="md"
    >
      <Stack gap="sm">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          data={[
            { label: 'Comanda Cocina', value: 'comanda' },
            { label: printOrder.boletaNum ? 'Boleta Interna' : 'Ticket Cliente', value: 'boleta' },
          ]}
        />
        <Paper withBorder p="xs" className="pos-surface-subtle" mah={340} style={{ overflowY: 'auto' }}>
          <Code id="mantine-print-area" block fz="xs" bg="transparent">
            {previewText}
          </Code>
        </Paper>
        <Group justify="flex-end" gap="xs" wrap="wrap">
          <Button variant="default" leftSection={<IconDownload size={16} />} onClick={handleDownloadPdf}>
            PDF
          </Button>
          <Button variant="default" leftSection={<IconPrinter size={16} />} onClick={handleBrowserPrint}>
            Imprimir navegador
          </Button>
          <Button loading={printing} leftSection={<IconPrinter size={16} />} onClick={handleThermal}>
            Imprimir BIXOLON
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function PaymentConfirmModal({ mode, order, onClose }) {
  const { syncNow, notify, triggerCue, setPrintOrder } = usePos();
  const [method, setMethod] = useState('Yape');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!order) return;
    if (['Yape', 'Plin', 'Efectivo', 'Tarjeta'].includes(order.paymentMethod)) {
      setMethod(order.paymentMethod);
    } else {
      setMethod(order.channel === 'DELIVERY' ? 'Yape' : 'Efectivo');
    }
  }, [order]);

  if (!order) return null;
  const isDeliveryVerify = mode === 'verify-delivery';

  const handleConfirm = async () => {
    setSaving(true);
    try {
      const res = isDeliveryVerify
        ? await posApi.approveOrder(order.id, { verifiedPayment: true, paymentMethod: method })
        : await posApi.payOrder(order.id, { paymentMethod: method });
      await syncNow({ force: true });
      triggerCue('payment-success');
      if (isDeliveryVerify) {
        notify('Pago confirmado', `${order.code} pasó a En preparación (${method}).`, 'teal');
      } else {
        notify('Cobro registrado', `Pedido ${order.code} cobrado con ${method}.`, 'teal');
        if (res?.order?.boletaNum) setPrintOrder(res.order);
      }
      onClose();
    } catch (err) {
      triggerCue('error');
      notify('No se pudo procesar', err.message, 'red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      opened={Boolean(order)}
      onClose={onClose}
      title={isDeliveryVerify ? `Confirmar pago · ${order.code}` : `Cobrar pedido · ${order.code}`}
      size="md"
    >
      <Stack gap="md">
        <Paper p="sm" className="pos-surface-subtle" withBorder>
          <Group justify="space-between" align="flex-start" wrap="nowrap" gap="md">
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Text size="sm" c="dimmed">
                Cliente: <strong>{order.customer}</strong>
              </Text>
              {order.channel === 'DELIVERY' && order.address && (
                <Text size="xs" c="dimmed" mt={2} lineClamp={2}>
                  Entrega: {order.address}
                </Text>
              )}
            </Box>
            <Text size="lg" fw={800} className="pos-num" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              {money(order.total)}
            </Text>
          </Group>
          {order.paymentRef && (
            <Text size="xs" c="dimmed" mt={4}>
              Referencia reportada: <span className="pos-mono">{order.paymentRef}</span>
            </Text>
          )}
          {(order.items || []).length > 0 && (
            <Stack gap={6} mt="xs">
              {(order.items || []).map((it, idx) => (
                <Box key={`${it.menuId || 'item'}-${idx}`}>
                  <Text size="xs" fw={600}>
                    • {it.qty}× {it.name}
                    {it.flavors?.length ? ` (${it.flavors.join(', ')})` : ''}
                    {it.extras?.length ? ` + ${it.extras.map(e => e.name || e).join(', ')}` : ''}
                  </Text>
                  {it.note && (
                    <NoteCallout mt={4}>
                      Nota: {it.note}
                    </NoteCallout>
                  )}
                </Box>
              ))}
            </Stack>
          )}
          {order.note && (
            <NoteCallout mt={8}>
              Nota del pedido: {order.note}
            </NoteCallout>
          )}
        </Paper>

        <Select
          label="Método de pago recibido"
          data={['Yape', 'Plin', 'Efectivo', 'Tarjeta']}
          value={method}
          onChange={v => v && setMethod(v)}
          allowDeselect={false}
        />

        <Text size="xs" c="dimmed">
          {isDeliveryVerify
            ? 'Al confirmar, el pago queda registrado en Caja/Boletas, se descuenta el inventario y el pedido pasa a En preparación.'
            : 'Se registrará el ingreso en Caja y se emitirá la boleta interna correspondiente.'}
        </Text>

        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose} disabled={saving}>
            Volver
          </Button>
          <Button color="teal" loading={saving} leftSection={<IconCheck size={16} />} onClick={handleConfirm}>
            {isDeliveryVerify ? 'Confirmar pago' : 'Cobrar pedido'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function EditOrderModal({ order, onClose }) {
  const { catalog, syncNow, notify, triggerCue } = usePos();
  const [items, setItems] = useState([]);
  const [addedItems, setAddedItems] = useState([]);
  const [addProductId, setAddProductId] = useState('');
  const [takeaway, setTakeaway] = useState(false);
  const [tapers, setTapers] = useState(0);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!order) return;
    const baseItems = (order.items || [])
      .filter(i => i.menuId !== 'taper' && i.menuId !== 'delivery-card-fee')
      .map(i => ({ ...i }));
    const taperItem = (order.items || []).find(i => i.menuId === 'taper');
    setItems(baseItems);
    setAddedItems([]);
    setTakeaway(Boolean(order.takeaway));
    setTapers(taperItem ? Number(taperItem.qty) || 0 : 0);
    setNote(order.note || '');
    const firstActive = catalog.find(p => !p.retired);
    setAddProductId(firstActive?.id || '');
  }, [order, catalog]);

  const isPaid = order?.paymentStatus === 'PAGADO';
  // Hooks must run on every render, also while the modal is closed (order === null).
  const previewPricing = useMemo(() => {
    if (!order) return { total: 0 };
    if (isPaid) return { total: order.total };
    return priceOrder(items, { tapers, channel: order.channel, paymentMethod: order.paymentMethod });
  }, [items, tapers, order, isPaid]);

  if (!order) return null;

  const handleQtyDelta = (idx, delta) => {
    setItems(prev => {
      const next = prev.map((it, i) => (i === idx ? { ...it, qty: Math.max(0, (Number(it.qty) || 0) + delta) } : it));
      return next.filter(it => it.qty > 0);
    });
  };

  const handleAddProduct = () => {
    const product = catalog.find(p => p.id === addProductId && !p.retired);
    if (!product) return;
    const newItem = {
      menuId: product.id,
      name: product.name,
      unitPrice: Number(product.price) || 0,
      qty: 1,
      extras: [],
      flavors: [],
      note: '',
    };
    setItems(prev => [...prev, newItem]);
    setAddedItems(prev => [...prev, { menuId: product.id, qty: 1, extras: [], flavors: [], note: '' }]);
  };

  const handleSave = async () => {
    if (!items.length) {
      notify('Pedido vacío', 'Conserva al menos un producto en la comanda.', 'red');
      return;
    }
    setSaving(true);
    try {
      await posApi.editOrder(order.id, {
        takeaway,
        tapers,
        note,
        items: items.map(it => ({
          menuId: it.menuId,
          qty: it.qty,
          note: it.note || '',
          extras: (it.extras || []).map(e => (typeof e === 'string' ? e : e.id)),
          flavors: it.flavors || [],
        })),
        ...(addedItems.length && !isPaid ? { addedItems } : {}),
      });
      await syncNow({ force: true });
      triggerCue('action-success');
      notify('Comanda actualizada', `Se guardaron los cambios en ${order.code}.`, 'teal');
      onClose();
    } catch (err) {
      triggerCue('error');
      notify('No se pudo editar', err.message, 'red');
    } finally {
      setSaving(false);
    }
  };

  const activeCatalogOptions = catalog
    .filter(p => !p.retired)
    .map(p => ({ value: p.id, label: `${p.name} · ${money(p.price)}` }));

  return (
    <Modal opened={Boolean(order)} onClose={onClose} title={`Editar comanda · ${order.code}`} size="lg">
      <Stack gap="md">
        {isPaid && (
          <Badge color="orange" variant="light" size="lg">
            Pedido ya pagado: solo puedes editar notas o modalidad para llevar
          </Badge>
        )}

        <Stack gap="xs">
          {items.map((it, idx) => (
            <Paper key={`${it.menuId}-${idx}`} p="xs" withBorder>
              <Group justify="space-between" wrap="nowrap">
                <Box style={{ flex: 1 }}>
                  <Text size="sm" fw={700}>
                    {it.name}
                  </Text>
                  {it.flavors?.length > 0 && (
                    <Text size="xs" c="dimmed">
                      Sabores: {it.flavors.join(', ')}
                    </Text>
                  )}
                  {it.extras?.length > 0 && (
                    <Text size="xs" c="dimmed">
                      Extras: {it.extras.map(e => e.name || e).join(', ')}
                    </Text>
                  )}
                  {productHasFries(catalog.find(p => p.id === it.menuId)) && (
                    <SauceChips
                      value={noteSauces(it.note)}
                      onChange={vals =>
                        setItems(prev => prev.map((row, rIdx) => (rIdx === idx ? { ...row, note: noteWithSauces(row.note, vals) } : row)))
                      }
                    />
                  )}
                  <TextInput
                    size="xs"
                    mt={6}
                    placeholder="Nota del producto (ej. sin cebolla)"
                    maxLength={200}
                    value={noteWithoutSauces(it.note)}
                    onChange={e => {
                      const val = e.currentTarget.value;
                      setItems(prev =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, note: noteWithSauces(val, noteSauces(row.note)) } : row))
                      );
                    }}
                  />
                </Box>
                <Group gap="xs" wrap="nowrap">
                  <Text size="sm" fw={600} className="pos-num">
                    {money((Number(it.qty) || 0) * (Number(it.unitPrice) || 0))}
                  </Text>
                  {!isPaid && (
                    <>
                      <ActionIcon variant="default" size="md" onClick={() => handleQtyDelta(idx, -1)} aria-label="Restar">
                        {it.qty <= 1 ? <IconTrash size={15} /> : <IconMinus size={15} />}
                      </ActionIcon>
                      <Text size="sm" fw={700} w={22} ta="center">
                        {it.qty}
                      </Text>
                      <ActionIcon variant="default" size="md" onClick={() => handleQtyDelta(idx, 1)} aria-label="Sumar">
                        <IconPlus size={15} />
                      </ActionIcon>
                    </>
                  )}
                </Group>
              </Group>
            </Paper>
          ))}
        </Stack>

        {!isPaid && (
          <Group align="flex-end" gap="xs">
            <Select
              label="Agregar plato o bebida"
              data={activeCatalogOptions}
              value={addProductId}
              onChange={v => v && setAddProductId(v)}
              searchable
              style={{ flex: 1 }}
            />
            <Button variant="light" leftSection={<IconPlus size={16} />} onClick={handleAddProduct}>
              Agregar
            </Button>
          </Group>
        )}

        <Divider />

        <Group grow align="center">
          {order.channel === 'MESA' && (
            <Switch
              label="Para llevar"
              checked={takeaway}
              onChange={e => setTakeaway(e.currentTarget.checked)}
              disabled={isPaid}
            />
          )}
          <NumberInput
            label="Táperes (S/ 1.00 c/u)"
            min={0}
            max={99}
            value={tapers}
            onChange={v => setTapers(Number(v) || 0)}
            disabled={isPaid}
          />
        </Group>

        <TextInput
          label="Nota del pedido"
          value={note}
          onChange={e => setNote(e.currentTarget.value)}
          maxLength={350}
          placeholder="Ej. Cremas aparte"
        />

        <Group justify="space-between" pt="xs">
          <Text size="md" fw={800} className="pos-num">
            Total estimado: {money(previewPricing.total)}
          </Text>
          <Group gap="xs">
            <Button variant="default" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button loading={saving} onClick={handleSave}>
              Guardar cambios
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
