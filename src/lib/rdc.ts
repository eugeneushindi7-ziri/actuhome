export const DEFAULT_CITY = "Kinshasa";
export const DEFAULT_CURRENCY = "USD";

export const DRC_CURRENCIES = [
  { code: "USD", label: "Dollar américain (USD)" },
  { code: "CDF", label: "Franc congolais (CDF)" },
] as const;

export const DRC_CITIES = [
  { name: "Kinshasa", latitude: -4.325, longitude: 15.322 },
  { name: "Lubumbashi", latitude: -11.664, longitude: 27.479 },
  { name: "Goma", latitude: -1.679, longitude: 29.223 },
  { name: "Bukavu", latitude: -2.509, longitude: 28.848 },
  { name: "Kisangani", latitude: 0.515, longitude: 25.191 },
  { name: "Matadi", latitude: -5.838, longitude: 13.463 },
  { name: "Kolwezi", latitude: -10.716, longitude: 25.472 },
  { name: "Mbuji-Mayi", latitude: -6.136, longitude: 23.589 },
  { name: "Kananga", latitude: -5.896, longitude: 22.416 },
  { name: "Likasi", latitude: -10.983, longitude: 26.738 },
  { name: "Bunia", latitude: 1.565, longitude: 30.252 },
] as const;

export function getCityCoordinates(city: string) {
  const match = DRC_CITIES.find(
    (item) => item.name.toLowerCase() === city.trim().toLowerCase()
  );
  const defaultCity = DRC_CITIES[0];
  return {
    lat: match?.latitude ?? defaultCity.latitude,
    lng: match?.longitude ?? defaultCity.longitude,
  };
}
