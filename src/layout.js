// Where things stand in the shop, and how people walk between them. The room
// runs from z = -4 at the back wall to z = 4 at the window on the street.

export const CHAIRS = [0.6, 2.3, -1.1, 4].map((x) => ({ x, z: -0.7 }))
export const SEATS = [0, 1, 2, 3, 4].map((i) => ({ x: -3.35, z: -1.2 + i * 0.86 }))
export const DOOR_X = 2.9
export const SIDEWALK = [5.3, 6.1, 6.9]
export const STREET_END = 17

const AISLE = -2.3
const BEHIND = 1.05
/** Where somebody stands when they have just got out of a chair. */
export const inFrontOf = (chair) => [CHAIRS[chair].x, CHAIRS[chair].z - 0.75]
const beside = (chair) => CHAIRS[chair].x - 0.85

export const waysIn = {
  street: (seat, side) => [[side * 9, SIDEWALK[0]], [DOOR_X, SIDEWALK[0]], [DOOR_X, 3.1], [AISLE, 2.9], [AISLE, SEATS[seat].z], [SEATS[seat].x, SEATS[seat].z]],
  chair: (seat, chair) => [[SEATS[seat].x, SEATS[seat].z], [AISLE, SEATS[seat].z], [AISLE, BEHIND], [beside(chair), BEHIND], [beside(chair), -1.5], inFrontOf(chair)],
}

export const waysOut = {
  chair: (chair, side) => [[beside(chair), -1.5], [beside(chair), BEHIND], [DOOR_X, 3.1], [DOOR_X, SIDEWALK[1]], [side * STREET_END, SIDEWALK[1]]],
  seat: (side) => [[AISLE, 2.9], [DOOR_X, 3.1], [DOOR_X, SIDEWALK[1]], [side * STREET_END, SIDEWALK[1]]],
}

export function secondsFor(path, speed) {
  let d = 0
  for (let i = 1; i < path.length; i++) d += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
  return d / speed
}

export const WALK_IN = 2.3
export const WALK_OVER = 2.7
