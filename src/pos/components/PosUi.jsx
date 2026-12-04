import React, { useState } from 'react';
import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Card,
  Collapse,
  Group,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core';
import { IconArrowRight, IconHelp, IconNote } from '@tabler/icons-react';
import { resolveProductIconPath } from '../../../public/menu-icons.js';

export const TONE_COLOR = {
  error: 'red',
  warning: 'orange',
  success: 'teal',
  neutral: 'brandGold',
};

export function stationBadgeColor(station) {
  return station === 'BARRA' ? 'teal' : 'gray';
}

/**
 * Shared top header band for every POS module: establishes clear H2 -> subtitle hierarchy,
 * aligns primary actions on the right, and keeps optional help guides 1 tap away.
 */
export function ModuleHeader({ title, subtitle, meta, helpTitle, helpText, actions }) {
  const [helpOpen, setHelpOpen] = useState(false);
  const toggleHelp = () => setHelpOpen(o => !o);

  return (
    <Box>
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
        <Box style={{ flex: '1 1 280px', minWidth: 0 }}>
          {/* On phones this row is the only header: 52 px with title and help. */}
          <Group gap="xs" align="center" wrap="nowrap" className="pos-module-bar">
            <Title order={1} fz={{ base: 20, sm: 26 }} fw={800} lh={1.15} style={{ letterSpacing: '-0.02em' }} lineClamp={1}>
              {title}
            </Title>
            {meta}
            {helpText && (
              <>
                <Button
                  visibleFrom="sm"
                  variant={helpOpen ? 'light' : 'subtle'}
                  size="compact-xs"
                  leftSection={<IconHelp size={14} />}
                  onClick={toggleHelp}
                >
                  {helpOpen ? 'Ocultar guía' : 'Guía'}
                </Button>
                <ActionIcon
                  hiddenFrom="sm"
                  variant={helpOpen ? 'light' : 'subtle'}
                  color="gray"
                  size={44}
                  ml="auto"
                  onClick={toggleHelp}
                  aria-label={helpOpen ? 'Ocultar guía' : 'Ver guía'}
                  aria-expanded={helpOpen}
                >
                  <IconHelp size={20} />
                </ActionIcon>
              </>
            )}
          </Group>
          {subtitle && (
            <Text size="sm" c="dimmed" mt={3} maw={700} visibleFrom="sm">
              {subtitle}
            </Text>
          )}
        </Box>
        {actions && (
          <Group gap="xs" wrap="wrap" className="pos-module-actions">
            {actions}
          </Group>
        )}
      </Group>

      {helpText && (
        <Collapse in={helpOpen}>
          <Alert variant="light" title={helpTitle || title} mt="sm" radius="md">
            {helpText}
          </Alert>
        </Collapse>
      )}
    </Box>
  );
}

/**
 * Uniform KPI card with strict single-row header alignment, large tabular metric,
 * optional semantic left border, and consistent bottom anchor.
 */
export function KpiStatCard({
  label,
  value,
  valueColor,
  hint,
  icon: Icon,
  iconColor = 'gray',
  tone,
  onClick,
  actionHint,
  className = '',
  children,
}) {
  return (
    <Card
      p={{ base: 'sm', sm: 'md' }}
      className={`pos-kpi-card ${className}`.trim()}
      data-tone={tone || undefined}
      data-interactive={onClick ? 'true' : undefined}
      style={{ cursor: onClick ? 'pointer' : undefined }}
      onClick={onClick}
    >
      <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
        <Text size="xs" fw={700} tt="uppercase" c="dimmed" lh={1.2} lineClamp={2} style={{ flex: 1, minWidth: 0 }}>
          {label}
        </Text>
        {Icon && (
          <ThemeIcon color={iconColor} variant="light" size={32} radius="md" style={{ flexShrink: 0 }}>
            <Icon size={17} />
          </ThemeIcon>
        )}
      </Group>

      <Title order={2} mt="xs" fz={{ base: 24, sm: 28 }} fw={800} lh={1.08} c={valueColor} className="pos-num">
        {value}
      </Title>

      {(hint || actionHint || children) && (
        <Box mt="xs">
          {(hint || actionHint) && (
            <Group justify="space-between" align="center" wrap="nowrap" gap={6}>
              <Text size="xs" c="dimmed" truncate style={{ flex: 1, minWidth: 0 }}>
                {hint || ''}
              </Text>
              {actionHint && (
                <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
                  {typeof actionHint === 'string' && (
                    <Text size="xs" fw={600} c="dimmed">
                      {actionHint}
                    </Text>
                  )}
                  <IconArrowRight size={14} opacity={0.65} />
                </Group>
              )}
            </Group>
          )}
          {children}
        </Box>
      )}
    </Card>
  );
}

/**
 * Framed filter/control bar separating module controls cleanly from data containers.
 */
export function ToolbarCard({ children, p = { base: 'xs', sm: 'sm' } }) {
  return (
    <Paper p={p} withBorder radius="md" className="pos-toolbar">
      {children}
    </Paper>
  );
}

/**
 * High-legibility ergonomic note container for customer/dish notes.
 */
export function NoteCallout({ label, children, mt = 6 }) {
  if (!children) return null;
  return (
    <Box className="pos-note-callout" mt={mt}>
      <IconNote size={15} style={{ flexShrink: 0, marginTop: 2 }} />
      <Text size="xs" fw={600} lh={1.35} style={{ minWidth: 0 }}>
        {label ? <strong>{label}: </strong> : null}
        {children}
      </Text>
    </Box>
  );
}

/**
 * Calm centered empty state inside cards/wells.
 */
export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <Paper p="xl" radius="md" className="pos-surface-subtle" withBorder>
      <Stack align="center" gap="xs" ta="center">
        {Icon && (
          <ThemeIcon size={44} radius="xl" variant="light" color="gray">
            <Icon size={22} />
          </ThemeIcon>
        )}
        <Text size="sm" fw={700}>
          {title}
        </Text>
        {description && (
          <Text size="xs" c="dimmed" maw={420}>
            {description}
          </Text>
        )}
        {action && <Box mt={4}>{action}</Box>}
      </Stack>
    </Paper>
  );
}

/**
 * Renders the custom The Burgers Brother SVG icon for any product or category
 * with theme-adaptive color (toasted amber in Light Mode, Carta gold in Dark Mode).
 */
export function PosFoodIcon({ product, size = 38 }) {
  const iconUrl = resolveProductIconPath(product);
  const iconPx = Math.round(size * 0.72);
  return (
    <span className="pos-food-icon-box" style={{ width: size, height: size }} aria-hidden="true">
      <span
        className="pos-food-icon-svg"
        style={{
          width: iconPx,
          height: iconPx,
          WebkitMaskImage: `url("${iconUrl}")`,
          maskImage: `url("${iconUrl}")`,
        }}
      />
    </span>
  );
}
