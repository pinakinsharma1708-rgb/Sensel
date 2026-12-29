import type {
  CategoryKey,
  FeedbackKey,
} from '../types';

export const CITY_NAME = 'Mumbai';
export const ALL_AREAS_LABEL = 'All Mumbai Areas';

export const AREAS: string[] = [
  ALL_AREAS_LABEL,
  'Bandra West',
  'Kala Ghoda',
  'Juhu',
  'Santacruz West',
  'Dadar',
];

export const OCCASIONS: string[] = [
  'Mehendi',
  'Haldi',
  'Sangeet',
  'Wedding / Pheras',
  'Reception',
  'Cocktail',
  'Festive / Puja',
];

export const STYLE_WORDS: string[] = [
  'Regal Heritage',
  'Minimalist Modern',
  'Boho Festive',
  'Dance-Friendly',
  'Heirloom Zardozi',
  'Pastel Romantic',
  'Shimmer & Sequin',
  'Handloom Silk',
];

export const COLOR_PALETTE: { name: string; hex: string }[] = [
  { name: 'Sindoor Red', hex: '#9E1B24' },
  { name: 'Rani Pink', hex: '#C81D63' },
  { name: 'Marigold Yellow', hex: '#E69F16' },
  { name: 'Emerald Green', hex: '#145A42' },
  { name: 'Ivory & Gold', hex: '#EDE3CE' },
  { name: 'Blush Pastel', hex: '#E7B9BD' },
  { name: 'Midnight Blue', hex: '#1C294A' },
  { name: 'Sage Mint', hex: '#8FA893' },
  { name: 'Wine Plum', hex: '#541A33' },
  { name: 'Champagne Gold', hex: '#C8A96A' },
  { name: 'Coral Peach', hex: '#DF7861' },
  { name: 'Black Onyx', hex: '#232023' },
];

export const NEUTRAL_METALLICS: string[] = ['Ivory & Gold', 'Champagne Gold'];

export const CATEGORIES: { key: CategoryKey; label: string }[] = [
  { key: 'outfit', label: 'Outfit' },
  { key: 'jewellery', label: 'Jewellery' },
  { key: 'footwear', label: 'Footwear' },
  { key: 'bag', label: 'Bag' },
];

export const BUDGET_PRESETS: number[] = [35000, 75000, 125000, 200000];

export const FEEDBACK_OPTIONS: { key: FeedbackKey; label: string; hint: string }[] = [
  { key: 'price', label: 'Lower price', hint: 'Cap total below the lowest shown look' },
  { key: 'colour', label: 'Different colours', hint: 'Exclude the main colour of rejected look(s)' },
  { key: 'style', label: 'Different style', hint: 'Shift away from the rejected look style' },
];

export const LIVE_DATA_NOTICE =
  'Browse available products published by approved shops and sellers on SENSEL.';
