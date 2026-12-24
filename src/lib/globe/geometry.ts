import land from '@/data/world_mask.json';

const RAD = Math.PI / 180;

export function unitVector(lat: number, lng: number) {
  const radius = Math.cos(lat * RAD);
  return [radius * Math.sin(lng * RAD), Math.sin(lat * RAD), radius * Math.cos(lng * RAD)];
}

// Column-major world-to-camera rotation, shared by WebGL, canvas and HTML markers.
export function orient(matrix: Float32Array, lat: number, lng: number) {
  const a = Math.cos(lat * RAD), b = Math.sin(lat * RAD);
  const c = Math.cos(lng * RAD), d = Math.sin(lng * RAD);
  matrix[0] = c;
  matrix[1] = -b * d;
  matrix[2] = a * d;
  matrix[3] = 0;
  matrix[4] = a;
  matrix[5] = b;
  matrix[6] = -d;
  matrix[7] = -b * c;
  matrix[8] = a * c;
}

function vertices() {
  const points = new Float32Array(land.count * 3);
  const mask = atob(land.mask);
  const longitude = Array.from({ length: land.width }, (_, x) =>
    unitVector(0, (x + 0.5) * 360 / land.width - 180));
  let offset = 0;
  for (let y = 0; y < land.height; y++) {
    const [, height, radius] = unitVector(90 - (y + 0.5) * 180 / land.height, 0);
    for (let x = 0; x < land.width; x++) {
      const i = y * land.width + x;
      if (!(mask.charCodeAt(i >> 3) & (1 << (i & 7)))) continue;
      points[offset++] = radius * longitude[x][0];
      points[offset++] = height;
      points[offset++] = radius * longitude[x][2];
    }
  }
  return points;
}

function grid() {
  const lines: number[] = [];
  for (let lat = -75; lat < 90; lat += 15) {
    for (let lng = -180; lng < 180; lng += 3) {
      lines.push(...unitVector(lat, lng), ...unitVector(lat, lng + 3));
    }
  }
  for (let lng = -180; lng < 180; lng += 15) {
    for (let lat = -90; lat < 90; lat += 3) {
      lines.push(...unitVector(lat, lng), ...unitVector(lat + 3, lng));
    }
  }
  return new Float32Array(lines);
}

// Decoded once when a globe is first mounted, shared across client-side navigation.
export const LAND = vertices();
export const GRID = grid();
