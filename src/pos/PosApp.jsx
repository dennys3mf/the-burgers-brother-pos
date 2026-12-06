import React, { useMemo, useState } from 'react';
import { Center, Loader, localStorageColorSchemeManager, MantineProvider, Stack, Text } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { getPosMantineTheme, posCssVariablesResolver } from './theme.js';
import { PosProvider, usePos } from './store/PosContext.jsx';
import { PosShell } from './components/PosShell.jsx';
import { EditOrderModal, PaymentConfirmModal, PrintOrderModal } from './components/OrderModals.jsx';
import { DashboardView } from './views/DashboardView.jsx';
import { OrdersView } from './views/OrdersView.jsx';
import { NewOrderView } from './views/NewOrderView.jsx';
import { KitchenView } from './views/KitchenView.jsx';
import { CatalogView } from './views/CatalogView.jsx';
import { CajaView } from './views/CajaView.jsx';
import { InventoryView } from './views/InventoryView.jsx';
import { KardexView } from './views/KardexView.jsx';
import { SuppliersView } from './views/SuppliersView.jsx';
import { AttendanceView } from './views/AttendanceView.jsx';
import { QrView } from './views/QrView.jsx';
import { RolesView, SettingsView } from './views/SettingsAndRolesView.jsx';

function PosWorkspace() {
  const { staffReady, activeNavId, routeState } = usePos();
  const [payModal, setPayModal] = useState(null);
  const [editModalOrder, setEditModalOrder] = useState(null);

  if (!staffReady) {
    return (
      <Center h="100dvh">
        <Stack align="center" gap="sm">
          <Loader size="lg" />
          <Text size="sm" c="dimmed" fw={600}>
            Validando tu sesión y cargando el POS…
          </Text>
        </Stack>
      </Center>
    );
  }

  const openDeliveryVerify = order => setPayModal({ mode: 'verify-delivery', order });
  const openCollect = order => setPayModal({ mode: 'collect', order });
  const openCollectFinish = order => setPayModal({ mode: 'collect-finish', order });

  let content = null;
  if (activeNavId === 'inicio') {
    content = (
      <DashboardView onOpenDeliveryVerify={openDeliveryVerify} onOpenCollect={openCollect} onOpenCollectFinish={openCollectFinish} />
    );
  } else if (activeNavId === 'pedidos') {
    content = (
      <OrdersView
        onOpenDeliveryVerify={openDeliveryVerify}
        onOpenCollect={openCollect}
        onOpenCollectFinish={openCollectFinish}
        onOpenEdit={order => setEditModalOrder(order)}
      />
    );
  } else if (activeNavId === 'nuevo-pedido') {
    content = <NewOrderView onOpenCollectFinish={openCollectFinish} />;
  } else if (activeNavId === 'cocina' || activeNavId === 'barra' || routeState.role === 'chef') {
    content = <KitchenView />;
  } else if (activeNavId === 'carta') {
    content = <CatalogView />;
  } else if (activeNavId === 'caja') {
    content = <CajaView />;
  } else if (activeNavId === 'inventario') {
    content = <InventoryView />;
  } else if (activeNavId === 'kardex') {
    content = <KardexView />;
  } else if (activeNavId === 'proveedores') {
    content = <SuppliersView />;
  } else if (activeNavId === 'asistencia') {
    content = <AttendanceView />;
  } else if (activeNavId === 'qr') {
    content = <QrView />;
  } else if (activeNavId === 'configuracion') {
    content = <SettingsView />;
  } else if (activeNavId === 'roles') {
    content = <RolesView />;
  } else {
    content = (
      <DashboardView onOpenDeliveryVerify={openDeliveryVerify} onOpenCollect={openCollect} onOpenCollectFinish={openCollectFinish} />
    );
  }

  return (
    <PosShell>
      {content}
      <PrintOrderModal />
      <PaymentConfirmModal
        mode={payModal?.mode}
        order={payModal?.order}
        onClose={() => setPayModal(null)}
      />
      <EditOrderModal order={editModalOrder} onClose={() => setEditModalOrder(null)} />
    </PosShell>
  );
}

const COLOR_SCHEME_KEY = 'tbb-pos-color-scheme';
const baseColorSchemeManager = localStorageColorSchemeManager({
  key: COLOR_SCHEME_KEY,
});

function readInitialScheme() {
  try {
    const saved = localStorage.getItem(COLOR_SCHEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'light';
  } catch {
    return 'light';
  }
}

export function PosApp() {
  const [scheme, setScheme] = useState(readInitialScheme);
  const theme = useMemo(() => getPosMantineTheme(scheme), [scheme]);
  const colorSchemeManager = useMemo(
    () => ({
      ...baseColorSchemeManager,
      set: value => {
        baseColorSchemeManager.set(value);
        if (value === 'light' || value === 'dark') setScheme(value);
      },
      clear: () => {
        baseColorSchemeManager.clear();
        setScheme('light');
      },
    }),
    []
  );

  return (
    <MantineProvider
      theme={theme}
      cssVariablesResolver={posCssVariablesResolver}
      defaultColorScheme="light"
      colorSchemeManager={colorSchemeManager}
    >
      <Notifications position="top-right" zIndex={1000} />
      <PosProvider>
        <PosWorkspace />
      </PosProvider>
    </MantineProvider>
  );
}
