/** Where a place sits on the relief, 0 to 1 across and down. The tiles are Web Mercator, so latitude is not linear. */
const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
export const BOUNDS = { west: 35.8428, east: 37.1941, north: 6.0695, south: 4.6421 };
export const uvOf = (lat: number, lng: number): [number, number] => [(lng - BOUNDS.west) / (BOUNDS.east - BOUNDS.west), (my(BOUNDS.north) - my(lat)) / (my(BOUNDS.north) - my(BOUNDS.south))];
