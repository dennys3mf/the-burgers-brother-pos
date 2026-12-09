import React, { useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Group,
  List,
  PasswordInput,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { IconChefHat, IconKey, IconPrinter, IconQrcode, IconShieldCheck, IconVolume } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { posApi } from '../services/api.js';
import { runBixolon } from '../../../public/bixolon.js';
import { ModuleHeader } from '../components/PosUi.jsx';

export function SettingsView() {
  const { staffArea, soundEnabled, toggleSound, bixolonConfig, updateBixolon, notify, triggerCue, kitchenScreen, syncNow, refreshAfterWrite } =
    usePos();
  const isAdmin = staffArea === 'admin';
  const [savingKitchen, setSavingKitchen] = useState(false);

  const handleKitchenToggle = async useKitchen => {
    setSavingKitchen(true);
    try {
      await posApi.updateSettings({ kitchenScreen: useKitchen });
      refreshAfterWrite();
      triggerCue('action-success');
      notify(
        useKitchen ? 'Pantalla de cocina activa' : 'Modo simple activo',
        useKitchen
          ? 'Los pedidos vuelven a pasar por Cocina.'
          : 'Nuevo pedido → Cobrar. La comanda se imprime sola. Caja e inventario siguen igual.',
        'teal'
      );
    } catch (err) {
      triggerCue('error');
      notify('No se pudo guardar', err.message, 'red');
    } finally {
      setSavingKitchen(false);
    }
  };
  const [printerName, setPrinterName] = useState(bixolonConfig.name);
  const [secure, setSecure] = useState(bixolonConfig.secure);
  const [chefPass, setChefPass] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSavePrinter = e => {
    e.preventDefault();
    updateBixolon({ name: printerName.trim() || 'Printer1', secure });
    notify('Impresora guardada', `Configuración BIXOLON (${printerName.trim() || 'Printer1'}) actualizada.`, 'teal');
  };

  const handleTestPrinter = async () => {
    try {
      await runBixolon({ name: printerName.trim() || 'Printer1', secure }, 'THE BURGERS BROTHER\nPrueba de impresion POS\n\n\n');
      triggerCue('action-success');
      notify('Impresión enviada', 'Se envió ticket de prueba a BIXOLON.', 'teal');
    } catch (err) {
      triggerCue('error');
      notify('Error BIXOLON', err.message, 'red');
    }
  };

  const handleSaveChefPass = async e => {
    e.preventDefault();
    setSaving(true);
    try {
      await posApi.updateChefPassword(chefPass);
      triggerCue('action-success');
      notify('Clave actualizada', 'Se cambió la clave de acceso para Cocina y Barra.', 'teal');
      setChefPass('');
    } catch (err) {
      triggerCue('error');
      notify('Error al actualizar clave', err.message, 'red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Configuración"
        subtitle="Alertas de sonido, impresora térmica BIXOLON y acceso de Cocina"
        helpTitle="Configuración del sistema y sonido"
        helpText="Activa o silencia las alertas sonoras en este dispositivo, configura tu impresora térmica o cambia la clave del área de Cocina."
      />

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        <Card p="md" className="pos-kpi-card" data-tone={soundEnabled ? 'success' : 'neutral'}>
          <Box>
            <Group justify="space-between" align="center" mb="xs">
              <Group gap="xs">
                <ThemeIcon variant="light" color={soundEnabled ? 'teal' : 'gray'} size={34}>
                  <IconVolume size={18} />
                </ThemeIcon>
                <Title order={4}>Notificaciones y sonido</Title>
              </Group>
              <Badge size="sm" color={soundEnabled ? 'teal' : 'gray'} variant="light">
                {soundEnabled ? 'Activo' : 'Silenciado'}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed" mb="md">
              Emite alertas sonoras cuando llegan pedidos nuevos o se marcan como listos en cocina.
            </Text>
          </Box>
          <Box pt="sm" style={{ borderTop: '1px solid var(--pos-border-soft)' }}>
            <Switch
              label={soundEnabled ? 'Sonido activo en este navegador' : 'Sonido silenciado'}
              checked={soundEnabled}
              onChange={toggleSound}
              size="md"
            />
          </Box>
        </Card>

        {isAdmin && (
          <Card p="md" className="pos-kpi-card">
            <Group gap="xs" mb="xs">
              <ThemeIcon variant="light" color="gray" size={34}>
                <IconChefHat size={18} />
              </ThemeIcon>
              <Title order={4}>Flujo de pedidos</Title>
            </Group>
            <Text size="sm" c="dimmed" mb="md">
              {kitchenScreen
                ? 'Cada pedido aprobado espera a que Cocina lo marque como listo.'
                : 'Modo simple: en Nuevo pedido cobras al momento o dejas el pedido por cobrar. La comanda se imprime sola y el chef no marca nada.'}
            </Text>
            <Box pt="sm" style={{ borderTop: '1px solid var(--pos-border-soft)' }}>
              <Switch
                size="md"
                label="Modo simple (sin cocina)"
                description="Para todos los equipos. Apágalo para volver a usar la pantalla de Cocina. Caja, tickets e inventario funcionan igual."
                checked={!kitchenScreen}
                disabled={savingKitchen}
                onChange={e => handleKitchenToggle(!e.currentTarget.checked)}
              />
            </Box>
          </Card>
        )}

        {isAdmin && (
          <Card p="md" className="pos-kpi-card">
            <Group gap="xs" mb="xs">
              <ThemeIcon variant="light" color="gray" size={34}>
                <IconPrinter size={18} />
              </ThemeIcon>
              <Title order={4}>Impresora térmica BIXOLON</Title>
            </Group>
            <form onSubmit={handleSavePrinter}>
              <Stack gap="sm">
                <TextInput label="Nombre lógico en WebPrintSDK" value={printerName} onChange={e => setPrinterName(e.currentTarget.value)} placeholder="Printer1" />
                <Switch label="Usar conexión local segura (HTTPS)" checked={secure} onChange={e => setSecure(e.currentTarget.checked)} />
                <Divider />
                <Group gap="xs">
                  <Button type="submit" size="sm">
                    Guardar impresora
                  </Button>
                  <Button type="button" variant="default" size="sm" onClick={handleTestPrinter}>
                    Probar impresión
                  </Button>
                </Group>
              </Stack>
            </form>
          </Card>
        )}

        {isAdmin && (
          <Card p="md" className="pos-kpi-card">
            <Group gap="xs" mb="xs">
              <ThemeIcon variant="light" color="gray" size={34}>
                <IconKey size={18} />
              </ThemeIcon>
              <Title order={4}>Clave de acceso de Cocina</Title>
            </Group>
            <form onSubmit={handleSaveChefPass}>
              <Stack gap="sm">
                <PasswordInput
                  label="Nueva clave para Cocina / Barra"
                  required
                  minLength={4}
                  placeholder="Mínimo 4 caracteres"
                  value={chefPass}
                  onChange={e => setChefPass(e.currentTarget.value)}
                />
                <Button type="submit" loading={saving} w="fit-content">
                  Actualizar clave
                </Button>
              </Stack>
            </form>
          </Card>
        )}
      </SimpleGrid>
    </Stack>
  );
}

export function RolesView() {
  return (
    <Stack gap="md">
      <ModuleHeader
        title="Roles"
        subtitle="Permisos de lo que ve y administra cada perfil en el POS"
      />

      <SimpleGrid cols={{ base: 1, md: 3 }} spacing="md">
        <Card p="md" className="pos-kpi-card">
          <Box>
            <Group justify="space-between" mb="sm">
              <Group gap="xs">
                <ThemeIcon variant="light" color="gray" size={34}>
                  <IconShieldCheck size={18} />
                </ThemeIcon>
                <Title order={4}>Admin · Nicol</Title>
              </Group>
              <Badge color="gray" variant="light">
                Control total
              </Badge>
            </Group>
            <Divider mb="sm" />
            <List size="sm" spacing="xs">
              <List.Item>Aprueba, confirma pagos Delivery, cobra, edita y despacha pedidos.</List.Item>
              <List.Item>Crea pedidos desde mostrador (Mesa, Para llevar o Delivery).</List.Item>
              <List.Item>Administra Caja, Tickets de consumo, Reportes gráficos, Inventario, Kardex y Proveedores.</List.Item>
              <List.Item>Administra asistencia del personal, QR y clave de Cocina.</List.Item>
            </List>
          </Box>
        </Card>

        <Card p="md" className="pos-kpi-card" data-tone="warning">
          <Box>
            <Group justify="space-between" mb="sm">
              <Group gap="xs">
                <ThemeIcon variant="light" color="orange" size={34}>
                  <IconChefHat size={18} />
                </ThemeIcon>
                <Title order={4}>Cocina</Title>
              </Group>
              <Badge color="orange" variant="light">
                Preparación
              </Badge>
            </Group>
            <Divider mb="sm" />
            <List size="sm" spacing="xs">
              <List.Item>Consulta comandas aprobadas de Cocina y Barra en tiempo real.</List.Item>
              <List.Item>Marca cada estación como lista o completa por código BB-/TBB-.</List.Item>
              <List.Item>Consulta la carta de referencia y ajusta el sonido de su pantalla.</List.Item>
              <List.Item>Sin acceso a Caja, Inventario, Proveedores, QR ni finanzas.</List.Item>
            </List>
          </Box>
        </Card>

        <Card p="md" className="pos-kpi-card" data-tone="success">
          <Box>
            <Group justify="space-between" mb="sm">
              <Group gap="xs">
                <ThemeIcon variant="light" color="teal" size={34}>
                  <IconQrcode size={18} />
                </ThemeIcon>
                <Title order={4}>Cliente</Title>
              </Group>
              <Badge color="teal" variant="light">
                Carta pública
              </Badge>
            </Group>
            <Divider mb="sm" />
            <List size="sm" spacing="xs">
              <List.Item>Escanea el QR de Mesa 1–6 o entra al enlace web Delivery.</List.Item>
              <List.Item>Navega la carta Black & Gold original, personaliza sabores/extras y arma su pedido.</List.Item>
              <List.Item>En Delivery guarda pedido con código TBB- y abre WhatsApp Business con su resumen.</List.Item>
            </List>
          </Box>
        </Card>
      </SimpleGrid>
    </Stack>
  );
}
