import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { posApi, redirectToStaffLogin } from '../services/api.js';
import {
  enablePosSound,
  isSoundEngineRunning,
  mutePosSound,
  playPosCue,
  readSoundPreference,
  readyPosSound,
  writeSoundPreference,
} from '../services/sounds.js';
import { loadBixolonConfig, printOrderWithBixolon, saveBixolonConfig } from '../services/printing.js';
import { preparationEntry } from '../../../public/staff-entry.js';
import { orderStations, stationReady } from '../../../public/preparation.js';
import { resolveActiveNavId } from '../../../public/pos/shell.js';
import { MENU } from '../../../public/catalog.js';
import { isRappiOrder } from '../../../public/order-pricing.js';

const PosContext = createContext(null);

export function parseStaffHash(rawHash = location.hash) {
  const clean = String(rawHash || '').replace(/^#/, '');
  const params = new URLSearchParams(clean);
  if (clean === 'modulos' || clean === 'personal') {
    return { role: 'modulos', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean === 'admin') {
    return { role: 'admin', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean === 'nuevo-pedido') {
    return { role: 'nuevo-pedido', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean === 'carta-admin') {
    return { role: 'carta-admin', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean === 'asistencia') {
    return { role: 'asistencia', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean === 'qr') {
    return { role: 'qr', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean === 'configuracion') {
    return { role: 'configuracion', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean === 'roles') {
    return { role: 'roles', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean.startsWith('gestion')) {
    const sub = params.get('gestion') || 'caja';
    const valid = ['inventario', 'kardex', 'proveedores', 'caja'].includes(sub) ? sub : 'caja';
    return { role: 'gestion', gestionSubtab: valid, prepStation: 'COCINA', prepFilter: 'pending' };
  }
  if (clean.startsWith('estacion=') || clean.startsWith('chef')) {
    const prep = preparationEntry(params);
    const station = prep?.get('estacion') === 'barra' ? 'BARRA' : 'COCINA';
    const isTerminados = clean === 'chef';
    return {
      role: 'chef',
      gestionSubtab: 'caja',
      prepStation: station,
      prepFilter: isTerminados ? 'ready' : 'pending',
    };
  }
  return { role: 'modulos', gestionSubtab: 'caja', prepStation: 'COCINA', prepFilter: 'pending' };
}

export function navIdToHash(navId) {
  switch (navId) {
    case 'inicio':
      return '#modulos';
    case 'pedidos':
      return '#admin';
    case 'nuevo-pedido':
      return '#nuevo-pedido';
    case 'cocina':
      return '#estacion=cocina';
    case 'barra':
      return '#estacion=barra';
    case 'terminados':
      return '#chef';
    case 'carta':
      return '#carta-admin';
    case 'inventario':
      return '#gestion=inventario';
    case 'kardex':
      return '#gestion=kardex';
    case 'proveedores':
      return '#gestion=proveedores';
    case 'caja':
      return '#gestion=caja';
    case 'asistencia':
      return '#asistencia';
    case 'qr':
      return '#qr';
    case 'configuracion':
      return '#configuracion';
    case 'roles':
      return '#roles';
    default:
      return '#modulos';
  }
}

export function PosProvider({ children }) {
  const [routeState, setRouteState] = useState(() => parseStaffHash(location.hash));
  const [staffReady, setStaffReady] = useState(false);
  const [staffArea, setStaffArea] = useState(null);
  const [posState, setPosState] = useState({
    orders: [],
    ingredients: [],
    suppliers: [],
    purchases: [],
    kardex: [],
    boletas: [],
    recipeQuantities: {},
    caja: { opening: 0, movements: [] },
    counters: { order: 0, tbbOrder: 0, boleta: 0, kardex: 0 },
  });
  const [catalog, setCatalog] = useState(MENU);
  const [activeShift, setActiveShift] = useState(null);
  const [lastClosedShift, setLastClosedShift] = useState(null);
  const [businessStatus, setBusinessStatus] = useState({ open: true, businessDate: '', isSunday: false });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(() => readSoundPreference());
  const [bixolonConfig, setBixolonConfig] = useState(() => loadBixolonConfig());
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [printOrder, setPrintOrder] = useState(null);
  const [syncNotice, setSyncNotice] = useState('');

  const etagRef = useRef('');
  const areaRef = useRef(null);
  const seenPendingRef = useRef(new Set());
  const firstSyncRef = useRef(true);
  // Every read gets a number. A read that started before the newest applied change (another read
  // or a write's own result) is dropped when it lands, so an old poll never undoes a fresh change.
  const syncSeqRef = useRef(0);
  const appliedSeqRef = useRef(0);

  const activeNavId = useMemo(() => resolveActiveNavId(routeState), [routeState]);

  const navigate = useCallback((navId, extra = {}) => {
    const hash = navIdToHash(navId);
    if (location.hash !== hash) {
      history.pushState(null, '', hash);
    }
    const parsed = parseStaffHash(hash);
    if (extra.prepFilter) parsed.prepFilter = extra.prepFilter;
    setRouteState(parsed);
  }, []);

  const notify = useCallback((title, message, color = 'blue') => {
    notifications.show({ title, message, color, autoClose: 3600 });
  }, []);

  const triggerCue = useCallback(
    (cue, volume = 1) => {
      if (!soundEnabled) return false;
      if (!isSoundEngineRunning()) {
        enablePosSound({ wait: false }).then(ok => {
          if (ok) playPosCue(cue, volume, true);
        });
        return false;
      }
      return playPosCue(cue, volume, soundEnabled);
    },
    [soundEnabled]
  );

  const toggleSound = useCallback(async () => {
    if (soundEnabled) {
      setSoundEnabled(false);
      writeSoundPreference(false);
      mutePosSound();
      notify('Sonido', 'Avisos sonoros silenciados.', 'gray');
      return false;
    }
    const ok = await enablePosSound({ wait: true });
    if (ok) {
      setSoundEnabled(true);
      writeSoundPreference(true);
      readyPosSound().then(() => playPosCue('action-success', 1, true));
      notify('Sonido', 'Avisos sonoros activados.', 'teal');
      return true;
    }
    setSoundEnabled(false);
    notify('Sonido', 'El navegador bloqueó el audio. Intenta hacer clic de nuevo.', 'yellow');
    return false;
  }, [soundEnabled, notify]);

  const updateBixolon = useCallback(nextCfg => {
    setBixolonConfig(nextCfg);
    saveBixolonConfig(nextCfg);
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const data = await posApi.getCatalog({ all: true });
      if (data?.products) setCatalog(data.products);
    } catch {}
  }, []);

  const syncNow = useCallback(
    async ({ force = false } = {}) => {
      try {
        let currentArea = areaRef.current;
        if (force) etagRef.current = '';
        const seq = ++syncSeqRef.current;
        let res = currentArea === 'chef'
          ? await posApi.getKitchen(etagRef.current)
          : await posApi.getState(etagRef.current);

        if (!res) return false;
        if (res.notModified) return true;
        if (seq < appliedSeqRef.current) return true;
        appliedSeqRef.current = seq;

        const nextEtag = res.headers?.get('ETag');
        if (nextEtag) etagRef.current = nextEtag;

        if (currentArea === 'chef' || (!currentArea && res.orders && !res.state)) {
          currentArea = 'chef';
          areaRef.current = 'chef';
          setStaffArea('chef');
          setPosState(prev => ({ ...prev, orders: res.orders || [] }));
          if (res.businessStatus) setBusinessStatus(res.businessStatus);
        } else if (res.state) {
          currentArea = 'admin';
          areaRef.current = 'admin';
          setStaffArea('admin');
          setPosState(res.state);
          setActiveShift(res.activeShift || null);
          setLastClosedShift(res.lastClosedShift || null);
          if (res.businessStatus) setBusinessStatus(res.businessStatus);
          if (res.catalog) setCatalog(res.catalog);

          const pendingIds = (res.state.orders || [])
            .filter(o => o.status === 'POR_APROBAR')
            .map(o => o.id);
          if (!firstSyncRef.current) {
            const newlyArrived = pendingIds.filter(id => !seenPendingRef.current.has(id));
            if (newlyArrived.length) {
              triggerCue('new-order');
            }
          }
          seenPendingRef.current = new Set(pendingIds);
          firstSyncRef.current = false;
        }
        setStaffReady(true);
        setSyncNotice('');
        return true;
      } catch (err) {
        if (err?.status === 403 && areaRef.current !== 'chef') {
          areaRef.current = 'chef';
          etagRef.current = '';
          return syncNow({ force: true });
        }
        if (err?.status === 401) {
          redirectToStaffLogin();
          return false;
        }
        setSyncNotice(err?.message || 'Sin conexión temporal. Reintentando…');
        return false;
      }
    },
    [triggerCue]
  );

  /**
   * After a write (cobrar, aprobar, terminar…): show the order the server returned right away and
   * reload the rest in the background, instead of making the button wait for a full reload.
   * Returns the reload promise for the rare caller that needs to wait for it.
   */
  const refreshAfterWrite = useCallback(
    (savedOrder = null) => {
      // Reads already in flight started before this write: drop them when they land.
      appliedSeqRef.current = ++syncSeqRef.current;
      if (savedOrder?.id && areaRef.current !== 'chef') {
        setPosState(prev => {
          const orders = prev.orders || [];
          const index = orders.findIndex(o => o.id === savedOrder.id);
          if (index === -1) return prev;
          const next = orders.slice();
          next[index] = { ...orders[index], ...savedOrder };
          return { ...prev, orders: next };
        });
      }
      return syncNow({ force: true });
    },
    [syncNow]
  );

  // Sync on hash changes
  useEffect(() => {
    const onHash = () => setRouteState(parseStaffHash(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Redirect chef away from admin-only routes
  useEffect(() => {
    if (!staffReady || staffArea !== 'chef') return;
    const allowed = ['modulos', 'chef', 'carta-admin', 'configuracion'];
    if (!allowed.includes(routeState.role)) {
      navigate('inicio');
    }
  }, [staffReady, staffArea, routeState.role, navigate]);

  // Initial sync + polling + timer
  useEffect(() => {
    syncNow({ force: true });
    refreshCatalog();
    const pollId = setInterval(() => {
      if (!document.hidden) syncNow();
    }, 4500);
    const tickId = setInterval(() => setNowMs(Date.now()), 10000);
    const onVisible = () => {
      if (!document.hidden) syncNow();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(pollId);
      clearInterval(tickId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [syncNow, refreshCatalog]);

  // Arm default browser audio on first pointer interaction when enabled
  useEffect(() => {
    if (!soundEnabled) return undefined;
    const arm = () => {
      enablePosSound({ wait: false });
      window.removeEventListener('pointerdown', arm, true);
      window.removeEventListener('keydown', arm, true);
    };
    window.addEventListener('pointerdown', arm, true);
    window.addEventListener('keydown', arm, true);
    return () => {
      window.removeEventListener('pointerdown', arm, true);
      window.removeEventListener('keydown', arm, true);
    };
  }, [soundEnabled]);

  const metrics = useMemo(() => {
    const orders = posState.orders || [];
    const pendingCount = orders.filter(o => o.status === 'POR_APROBAR').length;
    const cocinaPending = orders.filter(
      o => ['EN_COCINA', 'LISTO_CHEF'].includes(o.status) && orderStations(o).includes('COCINA') && !stationReady(o, 'COCINA')
    ).length;
    const barraPending = orders.filter(
      o => ['EN_COCINA', 'LISTO_CHEF'].includes(o.status) && orderStations(o).includes('BARRA') && !stationReady(o, 'BARRA')
    ).length;
    return { pendingCount, cocinaPending, barraPending };
  }, [posState.orders]);

  // Shared setting from the server. Off = "Trabajar sin cocina": Pedidos closes orders itself.
  // Modo simple (sin cocina) by default: the kitchen step only shows when the shared setting turns it on.
  const kitchenScreen = posState.settings?.kitchenScreen === true;

  // Modo simple: the comanda (and the ticket after charging) go straight to the BIXOLON without a
  // preview. If the printer does not answer, the usual preview opens so it can be printed by hand.
  // Not awaited by callers: the SDK can take seconds to time out and must not block the counter.
  const autoPrint = useCallback(
    async (order, kind) => {
      if (!order) return;
      try {
        await printOrderWithBixolon(order, kind, bixolonConfig);
      } catch {
        notify(
          'No se imprimió solo',
          `La ticketera no respondió. Imprime ${kind === 'comanda' ? 'la comanda' : 'el ticket'} de ${order.code} desde la vista previa.`,
          'orange'
        );
        setPrintOrder({ ...order, printKind: kind });
      }
    },
    [bixolonConfig, notify]
  );

  // Modo simple, regla del usuario (2026-12-07): imprimir el ticket de consumo de un pedido sin cobrar
  // lo deja cobrado. Se registra en Efectivo (Rappi si es de Rappi) y se cierra como Entregado.
  // Returns the paid order to print, or null when nothing had to be charged.
  const ticketNeedsCharge = useCallback(
    order =>
      Boolean(order) &&
      !kitchenScreen &&
      order.paymentStatus !== 'PAGADO' &&
      !order.boletaNum &&
      !order.paymentRef &&
      order.channel !== 'DELIVERY' &&
      ['EN_COCINA', 'LISTO_CHEF'].includes(order.status),
    [kitchenScreen]
  );

  const chargeForTicket = useCallback(
    async order => {
      if (!ticketNeedsCharge(order)) return null;
      const method = isRappiOrder(order) ? 'Rappi' : 'Efectivo';
      const res = await posApi.payOrder(order.id, { paymentMethod: method, finish: true });
      refreshAfterWrite(res?.order);
      notify('Pedido cobrado', `Se imprimió el ticket: ${order.code} quedó cobrado con ${method}.`, 'teal');
      return res?.order || null;
    },
    [ticketNeedsCharge, refreshAfterWrite, notify]
  );

  const value = {
    kitchenScreen,
    autoPrint,
    chargeForTicket,
    ticketNeedsCharge,
    routeState,
    setRouteState,
    activeNavId,
    navigate,
    staffReady,
    staffArea,
    state: posState,
    catalog,
    refreshCatalog,
    activeShift,
    lastClosedShift,
    businessStatus,
    nowMs,
    metrics,
    soundEnabled,
    toggleSound,
    triggerCue,
    bixolonConfig,
    updateBixolon,
    selectedOrderId,
    setSelectedOrderId,
    printOrder,
    setPrintOrder,
    syncNow,
    refreshAfterWrite,
    syncNotice,
    notify,
  };

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
}

export function usePos() {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error('usePos must be used inside PosProvider');
  return ctx;
}
