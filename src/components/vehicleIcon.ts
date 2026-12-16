import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

export type VehicleIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

// A picture for each starting vehicle; ones the shop adds later get a plain truck
const VEHICLE_ICONS: Record<string, VehicleIconName> = {
  'two-wheeler': 'moped',
  'three-wheeler': 'rickshaw',
  'tata-ace': 'truck-outline',
  'pickup-8ft': 'truck-flatbed',
};

export const vehicleIcon = (id: string | null | undefined): VehicleIconName => (id && VEHICLE_ICONS[id]) || 'truck-outline';
