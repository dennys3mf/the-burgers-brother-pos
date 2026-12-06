import React from 'react';
import { Chip, Group, Text } from '@mantine/core';
import { FRIES_SAUCES } from '../../../public/catalog.js';

/** Free sauces (cremas) for a product that comes with fries. Several can be picked. */
export function SauceChips({ value = [], onChange, mt = 6, showLabel = true }) {
  return (
    <Group gap={4} mt={mt} wrap="wrap" align="center" className="pos-sauce-zone">
      {showLabel && (
        <Text size="12px" c="dimmed" fw={600} mr={2}>
          Cremas:
        </Text>
      )}
      <Chip.Group multiple value={value} onChange={vals => onChange(FRIES_SAUCES.filter(s => vals.includes(s)))}>
        {FRIES_SAUCES.map(sauce => (
          <Chip key={sauce} value={sauce} size="xs" radius="sm" variant="filled" color="orange">
            {sauce}
          </Chip>
        ))}
      </Chip.Group>
    </Group>
  );
}
