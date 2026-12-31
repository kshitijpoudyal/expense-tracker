import { categories, type IconName } from './types';

/** What a category can look like. */
export const COLORS = ['#5742D6', '#D97A12', '#C93A78', '#3D8FE8', '#12998A', '#A347BA', '#4C9A3A', '#C2503A', '#A38600', '#4A6FA5', '#8A5A44', '#A3A0B5'];
export const ICONS: IconName[] = [
  'pricetag-outline',
  'home-outline',
  'flash-outline',
  'shield-checkmark-outline',
  'phone-portrait-outline',
  'people-outline',
  'heart-outline',
  'gift-outline',
  'school-outline',
  'medkit-outline',
  'paw-outline',
  'game-controller-outline',
  'laptop-outline',
  'trending-up-outline',
  'globe-outline',
  'briefcase-outline',
  'card-outline',
  'construct-outline',
];

/** A readable id for a new category, unique among the ones that exist. */
export function newId(name: string) {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
  let id = base;
  for (let i = 2; id in categories; i++) id = `${base}-${i}`;
  return id;
}
