export type InitialFix = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  updatedAt: number;
};

type Position = {
  coords: { latitude: number; longitude: number; accuracy: number | null };
  timestamp: number;
};

/**
 * Publish a cached GPS fix before waiting on a fresh reading.
 * getCurrentPositionAsync can hang when the emulator already has a fix
 * and does not emit another update.
 */
export async function publishInitialFix(input: {
  getLastKnown: () => Promise<Position | null>;
  getCurrent: () => Promise<Position>;
  onFix: (fix: InitialFix) => void;
}): Promise<void> {
  const cached = await input.getLastKnown();
  if (cached) input.onFix(toFix(cached));
  const current = await input.getCurrent();
  input.onFix(toFix(current));
}

function toFix(position: Position): InitialFix {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
    updatedAt: position.timestamp,
  };
}
