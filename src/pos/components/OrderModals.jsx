import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Checkbox,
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
import { IconCheck, IconDownload, IconMinus, IconPlus, IconPrinter, IconShoppingBag, IconTrash } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import {
  buildThermalPreviewText,
  downloadOrderPdf,
  printBrowserHtml,
  printOrderWithBixolon,
} from '../services/printing.js';
import { escapeHtml, money } from '../../../public/pos/views.js';
import { receiptLogo } from '../../../public/receipt-logo.js';
import { isRappiOrder, PAYMENT_METHODS, paymentMethodsFor, priceOrder } from '../../../public/order-pricing.js';
import { cashChange, formatPen, fromCents, parseCents, QUICK_CASH_CENTS, toCents } from '../../../public/money.js';
import { NoteCallout } from './PosUi.jsx';
import { SauceChips } from './SauceChips.jsx';
import { formatWingFlavors, noteSauces, noteWithSauces, noteWithoutSauces, productHasFries } from '../../../public/catalog.js';

export function PrintOrderModal() {
  const { printOrder, setPrintOrder, bixolonConfig, notify, triggerCue, chargeForTicket, ticketNeedsCharge } = usePos();
  // Modo simple: printing (never viewing) the ticket of an unpaid order charges it (chargeForTicket).
  const [tab, setTab] = useState('comanda');
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!printOrder) return;
    // Pedidos opens either document on purpose (printKind); other callers keep the old default.
    setTab(printOrder.printKind || (printOrder.boletaNum ? 'boleta' : 'comanda'));
  }, [printOrder]);

  const previewText = useMemo(() => buildThermalPreviewText(printOrder, tab), [printOrder, tab]);
  // The customer ticket starts with the logo; its text stand-in (first line) is not shown twice.
  const showLogo = tab === 'boleta';
  const previewBody = showLogo ? previewText.replace(/^[^\n]*\n/, '') : previewText;

  if (!printOrder) return null;
  const needsCharge = tab === 'boleta' && ticketNeedsCharge(printOrder);

  // Modo simple: printing the ticket of an unpaid order charges it first (chargeForTicket).
  const ticketOrder = async () => {
    if (tab !== 'boleta') return printOrder;
    const paid = await chargeForTicket(printOrder);
    if (!paid) return printOrder;
    const next = { ...paid, printKind: 'boleta' };
    setPrintOrder(next);
    return next;
  };

  const handleThermal = async () => {
    setPrinting(true);
    try {
      const target = await ticketOrder();
      await printOrderWithBixolon(target, tab, bixolonConfig);
      triggerCue('action-success');
      notify('Impresora BIXOLON', `Se envió ${tab} de ${printOrder.code}.`, 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error de impresión', err.message || 'Verifica BIXOLON WebPrintSDK.', 'red');
    } finally {
      setPrinting(false);
    }
  };

  const handleBrowserPrint = async () => {
    try {
      const target = await ticketOrder();
      if (target !== printOrder) {
        // The paid ticket (with its number) prints once the preview shows it.
        setTimeout(() => printBrowserHtml(buildBrowserHtml(buildThermalPreviewText(target, tab))), 0);
        return;
      }
    } catch (err) {
      notify('No se pudo cobrar', err.message, 'red');
      return;
    }
    printBrowserHtml(buildBrowserHtml(previewText));
  };

  const buildBrowserHtml = text => {
    const body = showLogo ? text.replace(/^[^\n]*\n/, '') : text;
    const logo = showLogo
      ? `<img src="${receiptLogo}" alt="The Burgers Brother" style="display:block;width:60mm;max-width:100%;margin:0 auto 4px;">`
      : '';
    return `${logo}<pre style="white-space:pre-wrap;font-size:12px;margin:0;">${escapeHtml(body)}</pre>`;
  };

  const handleDownloadPdf = async () => {
    try {
      await downloadOrderPdf(printOrder, tab);
      notify('PDF generado', `${tab === 'comanda' ? 'Comanda' : 'Ticket'} de ${printOrder.code} descargado.`, 'teal');
    } catch (err) {
      notify('Error al generar PDF', err.message, 'red');
    }
  };

  return (
    <Modal
      opened={Boolean(printOrder)}
      onClose={() => setPrintOrder(null)}
      title={`${tab === 'boleta' ? 'Ticket de consumo' : 'Comanda de preparación'} · ${printOrder.code}${
        tab === 'boleta' && printOrder.boletaNum ? ` (${printOrder.boletaNum})` : ''
      }`}
      size="md"
    >
      <Stack gap="sm">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          data={[
            { label: 'Comanda de preparación', value: 'comanda' },
            { label: 'Ticket de consumo', value: 'boleta' },
          ]}
        />
        <Paper withBorder p="xs" className="pos-surface-subtle" mah={340} style={{ overflowY: 'auto' }}>
          {showLogo && (
            <img
              src={receiptLogo}
              alt="The Burgers Brother"
              style={{ display: 'block', width: 192, maxWidth: '100%', margin: '4px auto 0', background: '#fff' }}
            />
          )}
          <Code id="mantine-print-area" block fz="xs" bg="transparent">
            {previewBody}
          </Code>
        </Paper>
        <Group justify="flex-end" gap="xs" wrap="wrap">
          <Button variant="default" leftSection={<IconDownload size={16} />} onClick={handleDownloadPdf}>
            PDF
          </Button>
          <Button
            variant="default"
            leftSection={<IconPrinter size={16} />}
            onClick={handleBrowserPrint}
          >
            Imprimir navegador
          </Button>
          <Button
            loading={printing}
            leftSection={<IconPrinter size={16} />}
            onClick={handleThermal}
          >
            {needsCharge ? 'Cobrar e imprimir' : 'Imprimir BIXOLON'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}


export function PaymentConfirmModal({ mode, order, onClose }) {
  const { syncNow, refreshAfterWrite, notify, triggerCue, setPrintOrder, kitchenScreen, autoPrint } = usePos();
  const [method, setMethod] = useState('Efectivo');
  const [received, setReceived] = useState('');
  const [digitalConfirmed, setDigitalConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!order) return;
    if (paymentMethodsFor(order).includes(order.paymentMethod)) {
      setMethod(order.paymentMethod);
    } else if (isRappiOrder(order)) {
      setMethod('Rappi');
    } else {
      setMethod(order.channel === 'DELIVERY' ? 'Yape' : 'Efectivo');
    }
    setReceived('');
    setDigitalConfirmed(false);
  }, [order]);

  if (!order) return null;
  const isDeliveryVerify = mode === 'verify-delivery';
  // collect-finish: charge and close the order in one step (no kitchen screen).
  const finishOnPay = mode === 'collect-finish';
  const methods = isDeliveryVerify ? PAYMENT_METHODS : paymentMethodsFor(order);
  const dueCents = toCents(order.total);
  const isCash = method === 'Efectivo' && !isDeliveryVerify;
  const receivedCents = parseCents(received);
  const cash = cashChange(dueCents, receivedCents ?? 0);
  const receivedInvalid = received.trim() !== '' && receivedCents === null;
  const canConfirm = isCash ? receivedCents !== null && cash.missing === 0 : digitalConfirmed || method === 'Efectivo';

  const handleConfirm = async () => {
    if (inFlight.current || !canConfirm) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const res = isDeliveryVerify
        ? await posApi.approveOrder(order.id, { verifiedPayment: true, paymentMethod: method })
        : await posApi.payOrder(order.id, {
            paymentMethod: method,
            ...(isCash ? { cashReceived: fromCents(receivedCents).toFixed(2) } : {}),
            ...(finishOnPay ? { finish: true } : {}),
          });
      refreshAfterWrite(res?.order);
      triggerCue('payment-success');
      if (isDeliveryVerify) {
        notify('Pago confirmado', `${order.code} pasó a En preparación (${method}).`, 'teal');
      } else {
        const changeText = isCash && res?.cashChange !== undefined ? ` Vuelto: ${formatPen(toCents(res.cashChange))}.` : '';
        notify(
          finishOnPay ? 'Pedido terminado' : 'Cobro registrado',
          `Pedido ${order.code} cobrado con ${method}.${changeText}`,
          'teal'
        );
        if (res?.order?.boletaNum) {
          // Cash details come from the server's recalculation and only travel with this first print.
          const printable = { ...res.order, cashReceived: res.cashReceived, cashChange: res.cashChange };
          // Modo simple: the ticket prints by itself; with the kitchen screen it opens the preview as before.
          if (!kitchenScreen) autoPrint(printable, 'boleta');
          else setPrintOrder(printable);
        }
      }
      onClose();
    } catch (err) {
      triggerCue('error');
      notify('No se pudo procesar', err.message, 'red');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      opened={Boolean(order)}
      onClose={saving ? () => {} : onClose}
      title={
        isDeliveryVerify
          ? `Confirmar pago · ${order.code}`
          : finishOnPay && !kitchenScreen
          ? `Cobrar · ${order.customer || order.code}`
          : `${finishOnPay ? 'Cobrar y terminar' : 'Cobrar pedido'} · ${order.code}`
      }
      size="md"
    >
      <form
        onSubmit={e => {
          e.preventDefault();
          handleConfirm();
        }}
      >
        <Stack gap="md">
          <Group justify="space-between" align="flex-end" wrap="nowrap" gap="md">
            <Box style={{ minWidth: 0 }}>
              <Text size="sm" c="dimmed">
                {order.customer}
              </Text>
              {order.paymentRef && (
                <Text size="xs" c="dimmed" mt={2}>
                  Referencia reportada: <span className="pos-mono">{order.paymentRef}</span>
                </Text>
              )}
            </Box>
            <Box ta="right" style={{ flexShrink: 0 }}>
              <Text size="xs" c="dimmed" fw={600}>
                Total a cobrar
              </Text>
              <Text fz={24} fw={800} lh={1.1} className="pos-num" data-testid="payment-total">
                {formatPen(dueCents)}
              </Text>
            </Box>
          </Group>

          {(order.items || []).length > 0 && (
            <Stack gap={4} mah={150} style={{ overflowY: 'auto' }} aria-label="Productos del pedido">
              {(order.items || []).map((it, idx) => (
                <Box key={`${it.menuId || 'item'}-${idx}`}>
                  <Group justify="space-between" wrap="nowrap" gap="xs">
                    <Text size="sm" lineClamp={2}>
                      {it.qty}× {it.name}
                      {it.flavors?.length ? ` (${formatWingFlavors(it.flavors)})` : ''}
                      {it.extras?.length ? ` + ${it.extras.map(e => e.name || e).join(', ')}` : ''}
                      {it.takeaway ? ' · Para llevar' : ''}
                    </Text>
                    <Text size="sm" className="pos-num" style={{ flexShrink: 0 }}>
                      {formatPen(toCents(it.qty * it.unitPrice))}
                    </Text>
                  </Group>
                  {it.note && <NoteCallout mt={2}>Nota: {it.note}</NoteCallout>}
                </Box>
              ))}
            </Stack>
          )}
          {order.note && <NoteCallout>Nota del pedido: {order.note}</NoteCallout>}

          <Box>
            <Text size="sm" fw={600} mb={6} id="payment-method-label">
              Método de pago
            </Text>
            <SegmentedControl
              fullWidth
              size="md"
              aria-labelledby="payment-method-label"
              value={method}
              onChange={value => {
                setMethod(value);
                setDigitalConfirmed(false);
              }}
              data={methods}
            />
          </Box>

          {isCash ? (
            <Stack gap="xs">
              <TextInput
                label="Efectivo recibido"
                description="Toca un billete o escribe el monto exacto que te entregaron."
                leftSection={<Text size="sm" c="dimmed">S/</Text>}
                inputMode="decimal"
                autoComplete="off"
                size="md"
                value={received}
                onChange={e => setReceived(e.currentTarget.value)}
                error={receivedInvalid ? 'Usa un importe positivo con hasta dos decimales.' : null}
                data-autofocus
              />
              <Group gap={6} wrap="wrap" role="group" aria-label="Montos rápidos">
                {QUICK_CASH_CENTS.map(cents => (
                  <Button
                    key={cents}
                    variant={receivedCents === cents ? 'filled' : 'default'}
                    size="sm"
                    h={44}
                    miw={64}
                    aria-pressed={receivedCents === cents}
                    onClick={() => setReceived(fromCents(cents).toFixed(2))}
                  >
                    S/ {fromCents(cents)}
                  </Button>
                ))}
                <Button
                  variant={receivedCents === dueCents ? 'filled' : 'light'}
                  size="sm"
                  h={44}
                  aria-pressed={receivedCents === dueCents}
                  onClick={() => setReceived(fromCents(dueCents).toFixed(2))}
                >
                  Pago exacto
                </Button>
              </Group>
              <Paper withBorder p="sm" className="pos-surface-subtle" aria-live="polite">
                <Group justify="space-between" gap="xs">
                  <Text size="sm" c="dimmed">Recibido</Text>
                  <Text size="sm" fw={600} className="pos-num">
                    {receivedCents === null ? '—' : formatPen(receivedCents)}
                  </Text>
                </Group>
                {cash.missing > 0 && receivedCents !== null ? (
                  <Group justify="space-between" gap="xs" mt={4}>
                    <Text fw={700} c="red">Faltan</Text>
                    <Text fz={20} fw={800} c="red" className="pos-num" data-testid="payment-missing">
                      {formatPen(cash.missing)}
                    </Text>
                  </Group>
                ) : (
                  <Group justify="space-between" gap="xs" mt={4}>
                    <Text fw={700}>Vuelto</Text>
                    <Text fz={20} fw={800} c={receivedCents === null ? 'dimmed' : 'teal'} className="pos-num" data-testid="payment-change">
                      {receivedCents === null ? '—' : formatPen(cash.change)}
                    </Text>
                  </Group>
                )}
              </Paper>
            </Stack>
          ) : method !== 'Efectivo' ? (
            <Checkbox
              size="md"
              checked={digitalConfirmed}
              onChange={e => setDigitalConfirmed(e.currentTarget.checked)}
              label={
                method === 'Rappi'
                  ? `Confirmo que el pedido figura como pagado en Rappi (${formatPen(dueCents)})`
                  : `Confirmo que recibí ${formatPen(dueCents)} por ${method}`
              }
              description={
                method === 'Tarjeta'
                  ? 'Revisa el voucher del POS de tarjeta.'
                  : method === 'Rappi'
                    ? 'Rappi paga al local después; no entra a la gaveta.'
                    : 'Revisa la notificación en el celular del negocio antes de confirmar.'
              }
            />
          ) : null}

          <Text size="xs" c="dimmed">
            {isDeliveryVerify
              ? 'Al confirmar, el pago queda registrado en Caja, se descuenta el inventario y el pedido pasa a En preparación.'
              : 'Se registra el total en Caja y se emite el ticket de consumo. La caja solo suma el total, no el billete recibido.'}
          </Text>

          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={onClose} disabled={saving} h={44}>
              Volver
            </Button>
            <Button type="submit" color="teal" h={44} loading={saving} disabled={!canConfirm} leftSection={<IconCheck size={16} />}>
              {isDeliveryVerify
                ? 'Confirmar pago'
                : finishOnPay && !kitchenScreen
                ? `Cobrar ${formatPen(dueCents)}`
                : finishOnPay
                ? 'Cobrar y terminar'
                : 'Cobrar pedido'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

export function EditOrderModal({ order, onClose }) {
  const { catalog, syncNow, refreshAfterWrite, notify, triggerCue } = usePos();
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

  // Mesa order not packed as a whole: each dish can still go «Para llevar».
  const lineTakeaway = order.channel === 'MESA' && !takeaway;
  const toggleLineTakeaway = idx => {
    const it = items[idx];
    if (!it) return;
    const nextOn = !it.takeaway;
    setItems(prev => prev.map((row, i) => (i === idx ? { ...row, takeaway: nextOn } : row)));
    // Kitchen dishes take one táper per unit, as when the order is created; a paid order keeps its amounts.
    const units = (it.station || catalog.find(p => p.id === it.menuId)?.station) === 'COCINA' ? Number(it.qty) || 0 : 0;
    if (!isPaid && units) setTapers(t => Math.max(0, Math.min(99, t + (nextOn ? units : -units))));
  };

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
      station: product.station,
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
      const res = await posApi.editOrder(order.id, {
        takeaway,
        tapers,
        note,
        items: items.map(it => ({
          menuId: it.menuId,
          qty: it.qty,
          note: it.note || '',
          extras: (it.extras || []).map(e => (typeof e === 'string' ? e : e.id)),
          flavors: it.flavors || [],
          ...(lineTakeaway && it.takeaway ? { takeaway: true } : {}),
        })),
        ...(addedItems.length && !isPaid ? { addedItems } : {}),
      });
      refreshAfterWrite(res?.order);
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
                      Sabores: {formatWingFlavors(it.flavors)}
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
                  {lineTakeaway && (
                    <Button
                      size="xs"
                      variant={it.takeaway ? 'filled' : 'default'}
                      color={it.takeaway ? 'teal' : 'gray'}
                      leftSection={<IconShoppingBag size={14} />}
                      aria-pressed={Boolean(it.takeaway)}
                      aria-label={`${it.name}: para llevar`}
                      onClick={() => toggleLineTakeaway(idx)}
                    >
                      Llevar
                    </Button>
                  )}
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
              label="Todo para llevar"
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
