const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
const MAX_PRECISION = 12;

export function encodeGeohash(lat: number, lon: number, precision: number = 5): string {
  // Validate inputs
  if (typeof lat !== 'number' || !Number.isFinite(lat)) {
    throw new TypeError(`lat must be a finite number; received ${lat}`);
  }
  if (typeof lon !== 'number' || !Number.isFinite(lon)) {
    throw new TypeError(`lon must be a finite number; received ${lon}`);
  }
  if (lat < -90 || lat > 90) {
    throw new RangeError(`lat must be between -90 and 90; received ${lat}`);
  }
  if (lon < -180 || lon > 180) {
    throw new RangeError(`lon must be between -180 and 180; received ${lon}`);
  }
  if (typeof precision !== 'number' || !Number.isFinite(precision)) {
    throw new TypeError(`precision must be a finite number; received ${precision}`);
  }
  if (!Number.isInteger(precision)) {
    throw new TypeError(`precision must be an integer; received ${precision}`);
  }
  if (precision < 1 || precision > MAX_PRECISION) {
    throw new RangeError(
      `precision must be between 1 and ${MAX_PRECISION} inclusive; received ${precision}`,
    );
  }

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
