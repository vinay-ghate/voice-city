export type VehicleKind = 'walk' | 'skates' | 'cycle' | 'bike' | 'car';
export interface VehicleDef { label: string; maxSpeed: number; accel: number; turnRate: number; radius: number; /** steering speed in rad/s for character-relative controls */ steer: number }

export const VEHICLES: Record<VehicleKind, VehicleDef> = {
  walk: { label: 'Walk', maxSpeed: 5, accel: 24, turnRate: 12, radius: 0.5, steer: 3.4 },
  skates: { label: 'Skates', maxSpeed: 8, accel: 10, turnRate: 7, radius: 0.5, steer: 2.6 },
  cycle: { label: 'Cycle', maxSpeed: 9, accel: 8, turnRate: 4.5, radius: 0.7, steer: 2.3 },
  bike: { label: 'Bike', maxSpeed: 16, accel: 12, turnRate: 3.2, radius: 0.9, steer: 2.0 },
  car: { label: 'Car', maxSpeed: 22, accel: 14, turnRate: 2.4, radius: 1.5, steer: 1.7 },
};
export const VEHICLE_KINDS = Object.keys(VEHICLES) as VehicleKind[];
export const isVehicle = (v: unknown): v is VehicleKind => typeof v === 'string' && v in VEHICLES;

