import React, { useState } from 'react';
import { Badge, Box, Button, Card, Group, Paper, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { IconBike, IconCopy, IconDownload, IconExternalLink } from '@tabler/icons-react';
import { usePos } from '../store/PosContext.jsx';
import { buildQrSvgMarkup, downloadQrPngFile } from '../services/printing.js';
import { ModuleHeader, ToolbarCard } from '../components/PosUi.jsx';

export function QrView() {
  const { notify } = usePos();
  const [baseUrl, setBaseUrl] = useState(() => {
    const isLocal = /^http:\/\/(127\.|localhost)/i.test(location.origin);
    return isLocal ? 'https://theburgersbrother.com' : location.origin;
  });

  const normalizedBase = baseUrl.trim().replace(/#.*$/, '');
  const deliveryUrl = `${normalizedBase}#delivery=1`;

  const copyUrl = async (url, label) => {
    try {
      await navigator.clipboard.writeText(url);
      notify('Copiado', `Enlace de ${label} copiado al portapapeles.`, 'teal');
    } catch {
      notify('Enlace', url, 'brandGold');
    }
  };

  return (
    <Stack gap="md">
      <ModuleHeader
        title="Códigos QR"
        subtitle="Descarga el QR de cada mesa o comparte el enlace web de Delivery"
        helpTitle="Códigos QR para mesas y enlace Delivery"
        helpText="Descarga o prueba el QR de cada mesa para pegarlo en el local. Para clientes por WhatsApp o redes sociales, usa el enlace web de Delivery de abajo."
      />

      <ToolbarCard>
        <TextInput
          label="URL pública del sitio"
          value={baseUrl}
          onChange={e => setBaseUrl(e.currentTarget.value)}
          placeholder="https://theburgersbrother.com"
          maw={440}
        />
      </ToolbarCard>

      <Card p="md">
        <Group justify="space-between" align="center" wrap="wrap" gap="md">
          <Box style={{ flex: '1 1 280px', minWidth: 0 }}>
            <Badge color="teal" variant="light" mb={6}>
              Enlace web público
            </Badge>
            <Title order={4}>Carta web para Delivery y Para llevar</Title>
            <Text size="xs" c="dimmed" mt={2}>
              Enlace único para redes sociales y WhatsApp. Permite enviar pedidos Delivery sin comprobante previo.
            </Text>
            <Text size="xs" fw={700} className="pos-mono" mt={6} truncate>
              {deliveryUrl}
            </Text>
          </Box>
          <Group gap="xs" wrap="wrap">
            <Button variant="default" size="sm" h={38} leftSection={<IconCopy size={16} />} onClick={() => copyUrl(deliveryUrl, 'Delivery')}>
              Copiar enlace
            </Button>
            <Button component="a" href={deliveryUrl} target="_blank" rel="noopener noreferrer" size="sm" h={38} leftSection={<IconBike size={16} />}>
              Abrir Carta Delivery
            </Button>
          </Group>
        </Group>
      </Card>

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {[1, 2, 3, 4, 5, 6].map(num => {
          const url = `${normalizedBase}#mesa=${num}`;
          const svg = buildQrSvgMarkup(url, 5, 4);
          return (
            <Card key={num} p="md" className="pos-kpi-card">
              <Group justify="space-between" align="center" mb="sm">
                <Title order={4}>Mesa {num}</Title>
                <Badge size="sm" variant="light" color="gray">
                  QR exclusivo
                </Badge>
              </Group>
              <Paper p="md" withBorder bg="white" style={{ display: 'flex', justifyContent: 'center' }} mb="sm">
                <Box dangerouslySetInnerHTML={{ __html: svg }} style={{ width: 176, height: 176 }} />
              </Paper>
              <Text size="xs" c="dimmed" truncate className="pos-mono" mb="sm">
                {url}
              </Text>
              <Group grow gap="xs">
                <Button size="xs" h={36} variant="default" leftSection={<IconDownload size={15} />} onClick={() => downloadQrPngFile(num, url)}>
                  PNG
                </Button>
                <Button size="xs" h={36} variant="default" leftSection={<IconCopy size={15} />} onClick={() => copyUrl(url, `Mesa ${num}`)}>
                  Copiar
                </Button>
                <Button component="a" href={url} target="_blank" rel="noopener noreferrer" size="xs" h={36} variant="default" leftSection={<IconExternalLink size={15} />}>
                  Probar
                </Button>
              </Group>
            </Card>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}
