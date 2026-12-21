import boundary from "./drc-boundary.json";

type Ring = number[][];
type Polygon = Ring[];

export const DRC_BOUNDARY_COORDINATES: Polygon[] =
  boundary.geometry.coordinates;

export const DRC_MAP_BOUNDS: [[number, number], [number, number]] = [
  [-14.2, 11.6],
  [6.1, 31.9],
];

function isPointInRing(latitude: number, longitude: number, ring: Ring) {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [longitudeI, latitudeI] = ring[i];
    const [longitudeJ, latitudeJ] = ring[j];
    const crossesLatitude = (latitudeI > latitude) !== (latitudeJ > latitude);
    const crossingLongitude =
      ((longitudeJ - longitudeI) * (latitude - latitudeI)) /
        (latitudeJ - latitudeI) +
      longitudeI;

    if (crossesLatitude && longitude < crossingLongitude) {
      inside = !inside;
    }
  }

  return inside;
}

export function isCoordinateInDrc(latitude: number, longitude: number) {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -13.46 ||
    latitude > 5.4 ||
    longitude < 12.2 ||
    longitude > 31.28
  ) {
    return false;
  }

  return DRC_BOUNDARY_COORDINATES.some((polygon) => {
    const [outerRing, ...holes] = polygon;
    return (
      Boolean(outerRing) &&
      isPointInRing(latitude, longitude, outerRing) &&
      !holes.some((hole) => isPointInRing(latitude, longitude, hole))
    );
  });
}
