import type { Coordinates, Restaurant } from "../types";

export const DEFAULT_DEMO_CENTER: Coordinates = {
  lat: 37.7749,
  lng: -122.4194
};

type MockTemplate = {
  id: string;
  name: string;
  category: string;
  offsetLat: number;
  offsetLng: number;
  isOpen: boolean;
  rating: number;
};

const MOCK_TEMPLATES: MockTemplate[] = [
  {
    id: "r-1",
    name: "Sunrise Noodle House",
    category: "Noodles",
    offsetLat: 0.004,
    offsetLng: 0.002,
    isOpen: true,
    rating: 4.6
  },
  {
    id: "r-2",
    name: "Coastal Burger Lab",
    category: "Burgers",
    offsetLat: -0.0035,
    offsetLng: 0.003,
    isOpen: true,
    rating: 4.3
  },
  {
    id: "r-3",
    name: "Green Bowl Kitchen",
    category: "Healthy",
    offsetLat: 0.0028,
    offsetLng: -0.0042,
    isOpen: false,
    rating: 4.4
  },
  {
    id: "r-4",
    name: "Brick Oven Slice",
    category: "Pizza",
    offsetLat: -0.0048,
    offsetLng: -0.0016,
    isOpen: true,
    rating: 4.1
  },
  {
    id: "r-5",
    name: "Riverfront Bento",
    category: "Japanese",
    offsetLat: 0.0015,
    offsetLng: 0.0044,
    isOpen: true,
    rating: 4.5
  }
];

const METERS_PER_DEGREE = 111_000;

function toDistanceMeters(offsetLat: number, offsetLng: number): number {
  const straightLine = Math.sqrt(offsetLat ** 2 + offsetLng ** 2) * METERS_PER_DEGREE;
  return Math.round(straightLine);
}

export function buildMockRestaurants(center: Coordinates): Restaurant[] {
  const now = new Date().toISOString();

  return MOCK_TEMPLATES.map((template) => ({
    id: template.id,
    name: template.name,
    category: template.category,
    position: {
      lat: center.lat + template.offsetLat,
      lng: center.lng + template.offsetLng
    },
    distanceMeters: toDistanceMeters(template.offsetLat, template.offsetLng),
    isOpen: template.isOpen,
    rating: template.rating,
    lastUpdatedAt: now
  }));
}

export const mockRestaurants: Restaurant[] = buildMockRestaurants(DEFAULT_DEMO_CENTER);
