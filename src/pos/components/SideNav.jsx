import React, { useState } from 'react';
import { ActionIcon, Avatar, Box, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { IconChevronDown, IconChevronRight, IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand } from '@tabler/icons-react';

// Per-browser memory of the «Más» group (modo simple); never sent to the server.
const MORE_OPEN_KEY = 'tbb.pos.nav.more';
const readMoreOpen = () => {
  try {
    return localStorage.getItem(MORE_OPEN_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Reusable POS side navigation.
 *
 * - `groups`: [{ id, label, items: [{ id, label, icon, disabled? }] }] (already filtered by role).
 * - `primaryAction`: optional { id, label, icon } rendered as the main button, never as a nav item,
 *   so it can never look selected at the same time as a destination.
 * - `compact`: icon-only rail with tooltips; `onToggleCompact` shows the collapse control.
 * - `badges`: { [id]: { text, tone } } semantic counters.
 * - `footer`: node anchored to the bottom (profile menu).
 * - A group with `collapsible: true` (modo simple «Más») starts closed and opens on tap;
 *   it stays open while one of its destinations is active.
 *
 * Only the destinations list scrolls; brand and footer stay in place.
 */
export function SideNav({
  brand,
  groups,
  primaryAction,
  primaryActive = false,
  activeId,
  badges = {},
  compact = false,
  onToggleCompact,
  onNavigate,
  footer,
  iconMap,
  fallbackIcon,
}) {
  const iconFor = item => iconMap[item.icon] || fallbackIcon;
  const [moreOpen, setMoreOpen] = useState(readMoreOpen);
  const toggleMore = () =>
    setMoreOpen(prev => {
      try {
        localStorage.setItem(MORE_OPEN_KEY, prev ? '0' : '1');
      } catch {
        /* private mode: the preference lasts for this session only */
      }
      return !prev;
    });

  const withTooltip = (label, node, key) =>
    compact ? (
      <Tooltip key={key} label={label} position="right" withArrow openDelay={150} offset={10} events={{ hover: true, focus: true, touch: false }}>
        {node}
      </Tooltip>
    ) : (
      <React.Fragment key={key}>{node}</React.Fragment>
    );

  const PrimaryIcon = primaryAction ? iconFor(primaryAction) : null;

  return (
    <Box className="pos-sidenav" data-compact={compact ? 'true' : undefined}>
      <Box className="pos-sidenav-head">
        <Avatar src={brand.logo} radius="md" size={34} alt="" className="pos-sidenav-logo" />
        {!compact && (
          <Box className="pos-sidenav-brand">
            <Text fz={14} fw={800} lh={1.2} lineClamp={2}>
              {brand.name}
            </Text>
            {brand.caption && (
              <Text size="xs" c={brand.captionTone || 'dimmed'} lh={1.25} truncate>
                {brand.caption}
              </Text>
            )}
          </Box>
        )}
        {onToggleCompact &&
          withTooltip(
            compact ? 'Expandir menú' : 'Contraer menú',
            <ActionIcon
              variant="subtle"
              color="gray"
              size={36}
              className="pos-sidenav-toggle"
              onClick={onToggleCompact}
              aria-label={compact ? 'Expandir menú' : 'Contraer menú'}
              aria-expanded={!compact}
            >
              {compact ? <IconLayoutSidebarLeftExpand size={20} stroke={1.75} /> : <IconLayoutSidebarLeftCollapse size={20} stroke={1.75} />}
            </ActionIcon>,
            'toggle'
          )}
      </Box>

      {primaryAction &&
        withTooltip(
          primaryAction.label,
          <UnstyledButton
            className="pos-sidenav-primary"
            data-active={primaryActive ? 'true' : undefined}
            aria-current={primaryActive ? 'page' : undefined}
            aria-label={compact ? primaryAction.label : undefined}
            onClick={() => onNavigate(primaryAction.id)}
          >
            <PrimaryIcon size={20} stroke={2} aria-hidden="true" />
            {!compact && <span>{primaryAction.label}</span>}
          </UnstyledButton>,
          'primary'
        )}

      <nav className="pos-sidebar-nav pos-sidenav-scroll" aria-label="Módulos del POS">
        {groups.map(group => {
          const holdsActive = !primaryActive && group.items.some(item => item.id === activeId);
          // The compact rail has no room for a toggle: it always lists every icon.
          const collapsible = Boolean(group.collapsible) && !compact;
          const open = !collapsible || moreOpen || holdsActive;
          return (
          <Box key={group.id} className="pos-sidenav-group" role="group" aria-labelledby={`nav-group-${group.id}`}>
            {collapsible ? (
              <UnstyledButton
                id={`nav-group-${group.id}`}
                className="pos-sidenav-label pos-sidenav-more"
                aria-expanded={open}
                disabled={holdsActive}
                onClick={toggleMore}
              >
                {open ? <IconChevronDown size={14} aria-hidden="true" /> : <IconChevronRight size={14} aria-hidden="true" />}
                <span>{group.label}</span>
              </UnstyledButton>
            ) : (
            <Text id={`nav-group-${group.id}`} className="pos-sidenav-label" aria-hidden={compact ? 'true' : undefined}>
              {group.label}
            </Text>
            )}
            {open && (
            <ul className="pos-sidenav-list">
              {group.items.map(item => {
                const Icon = iconFor(item);
                const active = !primaryActive && activeId === item.id;
                const badge = badges[item.id];
                const button = (
                  <UnstyledButton
                    className="pos-sidenav-item"
                    data-nav={item.id}
                    data-active={active ? 'true' : undefined}
                    aria-current={active ? 'page' : undefined}
                    aria-disabled={item.disabled ? 'true' : undefined}
                    aria-label={compact ? `${item.label}${badge ? `, ${badge.text} pendientes` : ''}` : undefined}
                    disabled={item.disabled}
                    onClick={() => !item.disabled && onNavigate(item.id)}
                  >
                    <span className="pos-sidenav-icon">
                      <Icon size={20} stroke={1.75} aria-hidden="true" />
                      {compact && badge && <span className="pos-sidenav-dot" data-tone={badge.tone} aria-hidden="true" />}
                    </span>
                    {!compact && <span className="pos-sidenav-text">{item.label}</span>}
                    {!compact && badge && (
                      <span className="pos-sidenav-count" data-tone={badge.tone}>
                        {badge.text}
                      </span>
                    )}
                  </UnstyledButton>
                );
                return <li key={item.id}>{withTooltip(badge ? `${item.label} · ${badge.text}` : item.label, button, item.id)}</li>;
              })}
            </ul>
            )}
          </Box>
          );
        })}
      </nav>

      {footer && <Box className="pos-sidebar-foot pos-sidenav-foot">{footer}</Box>}
    </Box>
  );
}
