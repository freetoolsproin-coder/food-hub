import { apiRequest } from './auth.js';

function getCoordinates() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not supported by this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location access in your browser settings and try again.'
          : error.code === error.POSITION_UNAVAILABLE
            ? 'Your location is unavailable. Please try again.'
            : 'Getting your location timed out. Please try again.';
        reject(new Error(message));
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  });
}

export async function getCurrentLocation() {
  const { latitude, longitude } = await getCoordinates();
  const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude) });
  return apiRequest(`/location/reverse?${params}`);
}
