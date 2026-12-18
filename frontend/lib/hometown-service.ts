import apiClient from './api-client';
import type { User } from './auth-service';

function remember(user: User): User {
  localStorage.setItem('user', JSON.stringify(user));
  return user;
}

export interface Fix {
  latitude: number;
  longitude: number;
  accuracy: number;
}

/** The device's current position, asked for fresh (no cached fix). */
export function currentPosition(): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser can’t share your location.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }),
      (error) => reject(new Error(
        error.code === error.PERMISSION_DENIED
          ? 'Location is blocked. Allow location for this site, then try again.'
          : 'We couldn’t get your location. Try again outdoors or with Wi‑Fi on.',
      )),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}

export const hometownService = {
  async set(place: string): Promise<User> {
    const response = await apiClient.put<User>('/hometown', { place });
    return remember(response.data);
  },

  async verifyWithPhoto(file: File): Promise<User> {
    const form = new FormData();
    form.append('file', file);
    const response = await apiClient.post<User>('/hometown/verify/photo', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return remember(response.data);
  },

  async verifyWithSelfie(file: File, fix: Fix): Promise<User> {
    const form = new FormData();
    form.append('file', file);
    form.append('latitude', String(fix.latitude));
    form.append('longitude', String(fix.longitude));
    form.append('accuracy', String(fix.accuracy));
    const response = await apiClient.post<User>('/hometown/verify/selfie', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return remember(response.data);
  },
};
