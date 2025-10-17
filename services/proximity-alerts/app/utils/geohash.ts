const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export function encodeGeohash(lat: number, lon: number, precision: number = 5): string {
  let minLat = -90,
    maxLat = 90;
  let minLon = -180,
    maxLon = 180;
  let hash = '';
  let isLon = true;
  let bits = 0;
  let bit = 0;

  while (hash.length < precision) {
    if (isLon) {
      const mid = (minLon + maxLon) / 2;
      if (lon > mid) {
        bits = (bits << 1) + 1;
        minLon = mid;
      } else {
        bits = (bits << 1) + 0;
        maxLon = mid;
      }
    } else {
      const mid = (minLat + maxLat) / 2;
      if (lat > mid) {
        bits = (bits << 1) + 1;
        minLat = mid;
      } else {
        bits = (bits << 1) + 0;
        maxLat = mid;
      }
    }

    isLon = !isLon;
    bit += 1;

    if (bit === 5) {
      hash += BASE32.charAt(bits);
      bits = 0;
      bit = 0;
    }
  }

  return hash;
}
