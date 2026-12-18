import { Box, ROAD_CENTERS, mulberry32 } from './world';

export const SURNAMES = ['Sharma', 'Patel', 'Iyer', 'Gupta', 'Singh', 'Reddy', 'Nair', 'Khan', 'Das', 'Mehta', 'Joshi', 'Kapoor', 'Banerjee', 'Chopra', 'Verma', 'Rao', 'Pillai', 'Menon', 'Bhat', 'Kulkarni', 'Desai', 'Shah', 'Mukherjee', 'Agarwal', 'Naidu', 'Yadav', 'Chauhan', 'Malhotra', 'Saxena', 'Bose'];
export const SHOPS = ['Sweets', 'Cafe', 'General Store', 'Books', 'Garage', 'Pharmacy', 'Tea Stall', 'Bakery', 'Tailors', 'Electronics', 'Clinic', 'Studio', 'Library', 'Hardware', 'Cycles', 'Bank', 'Dosa Corner', 'Chaat House', 'Jewellers', 'Florist', 'Fruits', 'Cinema', 'School', 'Post Office'];

/** Name of building number i. Unique for the first 720 buildings. */
export function buildingName(i: number): string {
  return `${SURNAMES[i % SURNAMES.length]} ${SHOPS[(i * 7 + Math.floor(i / SURNAMES.length)) % SHOPS.length]}`;
}

export interface Panel { x: number; y: number; z: number; rotY: number; w: number; h: number }
export interface Window extends Panel { lit: boolean }
export interface Facade { windows: Window[]; door: Panel; sign: Panel }

const FACES = [
  { rotY: 0, nx: 0, nz: 1 }, { rotY: Math.PI, nx: 0, nz: -1 },
  { rotY: Math.PI / 2, nx: 1, nz: 0 }, { rotY: -Math.PI / 2, nx: -1, nz: 0 },
];

/** Windows on all four walls, one door and a shop sign on the wall that faces outward from its block. */
export function facade(b: Box, i: number): Facade {
  const r = mulberry32(i * 7919 + 13);
  const bx = Math.round(b.x / 40) * 40, bz = Math.round(b.z / 40) * 40;
  // the door wall: alternate between the x-facing and z-facing outward wall
  const doorIdx = i % 2 === 0 ? (b.x >= bx ? 2 : 3) : (b.z >= bz ? 0 : 1);
  const windows: Window[] = [];
  let door!: Panel, sign!: Panel;
  FACES.forEach((f, fi) => {
    const len = f.nx !== 0 ? b.d : b.w;
    const half = f.nx !== 0 ? b.w / 2 : b.d / 2;
    const cx = b.x + f.nx * (half + 0.05), cz = b.z + f.nz * (half + 0.05);
    const tx = Math.cos(f.rotY), tz = -Math.sin(f.rotY);        // direction along the wall
    const at = (along: number, y: number, w: number, h: number): Panel => ({ x: cx + tx * along, y, z: cz + tz * along, rotY: f.rotY, w, h });
    if (fi === doorIdx) {
      door = at(0, 1.2, 1.5, 2.4);
      sign = at(0, 3.25, Math.min(5, len - 0.6), 0.9);
    }
    const cols = Math.max(1, Math.floor(len / 2.6));
    const rows = Math.max(1, Math.floor((b.h - 2.2) / 3));
    for (let row = 0; row < rows; row++) {
      if (fi === doorIdx && row === 0) continue;                // the door and sign take the ground floor
      for (let c = 0; c < cols; c++) {
        const w = at(((c + 0.5) / cols - 0.5) * len, 2.4 + row * 3, 1.1, 1.4) as Window;
        w.lit = r() < 0.3;
        windows.push(w);
      }
    }
  });
  return { windows, door, sign };
}
