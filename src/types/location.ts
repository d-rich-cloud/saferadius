export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type UserLocation = Coordinates & {
  accuracy: number | null;
  updatedAt: number;
};

export type LocationPermissionState =
  'undetermined' | 'granted' | 'denied' | 'restricted' | 'services_off' | 'checking';
