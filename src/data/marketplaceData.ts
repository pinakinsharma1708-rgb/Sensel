import type {
  CategoryKey,
  FeedbackKey,
  ProductRecord,
  SellerRecord,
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

export const SAMPLE_DATA_NOTICE =
  'Showing clearly labelled sample data until the admin publishes live local shop and online products. No invented store links or real inventory are claimed.';

export const LIVE_DATA_NOTICE =
  'Browse available products published by the SENSEL admin — local neighbourhood shops and curated online sellers.';

export const SAMPLE_SELLERS: SellerRecord[] = [
  {
    id: 'seller-a',
    sourceType: 'local_shop',
    name: 'Sample Local Shop A · Bandra Boutique',
    area: 'Bandra West',
    city: CITY_NAME,
    delivers: true,
    websiteUrl: '',
    specialty: 'Bridal lehengas, sarees, and festive sets',
    categories: ['outfit', 'jewellery', 'footwear', 'bag'],
    active: true,
    isSample: true,
  },
  {
    id: 'seller-b',
    sourceType: 'local_shop',
    name: 'Sample Local Shop B · Kala Ghoda Studio',
    area: 'Kala Ghoda',
    city: CITY_NAME,
    delivers: false,
    websiteUrl: '',
    specialty: 'Heritage weaves, evening drapes, and heirloom edits (in-store pickup)',
    categories: ['outfit', 'jewellery', 'footwear', 'bag'],
    active: true,
    isSample: true,
  },
  {
    id: 'seller-c',
    sourceType: 'online',
    name: 'Sample Online Seller C · Jewellery Edit',
    area: 'Online',
    city: '',
    delivers: true,
    websiteUrl: '',
    specialty: 'Kundan, temple gold, pearl chandbalis, and paired festive sets',
    categories: ['jewellery', 'bag', 'footwear', 'outfit'],
    active: true,
    isSample: true,
  },
  {
    id: 'seller-d',
    sourceType: 'local_shop',
    name: 'Sample Local Shop D · Santacruz Styling House',
    area: 'Santacruz West',
    city: CITY_NAME,
    delivers: true,
    websiteUrl: '',
    specialty: 'Bridal juttis, block heels, potlis, and festive looks',
    categories: ['footwear', 'bag', 'outfit', 'jewellery'],
    active: true,
    isSample: true,
  },
  {
    id: 'seller-e',
    sourceType: 'local_shop',
    name: 'Sample Local Shop E · Dadar Silk House',
    area: 'Dadar',
    city: CITY_NAME,
    delivers: false,
    websiteUrl: '',
    specialty: 'Banarasi & Kanjeevaram sarees with classic temple pairings (in-store only)',
    categories: ['outfit', 'jewellery', 'footwear', 'bag'],
    active: true,
    isSample: true,
  },
];

const SELLER_MAP = new Map<string, SellerRecord>(SAMPLE_SELLERS.map((s) => [s.id, s]));

function makeProduct(
  id: string,
  sku: string,
  sellerId: string,
  category: CategoryKey,
  subtype: string,
  name: string,
  price: number,
  color: string,
  occasions: string[],
  styles: string[],
): ProductRecord {
  const seller = SELLER_MAP.get(sellerId) || SAMPLE_SELLERS[0];
  return {
    id,
    sku,
    sourceType: seller.sourceType,
    shopId: seller.id,
    shopName: seller.name,
    area: seller.area,
    delivers: seller.delivers,
    sellerName: seller.sourceType === 'online' ? seller.name : '',
    productUrl: '',
    category,
    subtype,
    name: `${name} (Sample)`,
    price,
    color,
    occasions,
    styles,
    available: true,
    isSample: true,
  };
}

export const SAMPLE_PRODUCTS: ProductRecord[] = [
  // OUTFITS
  makeProduct('o-101', 'SMP-O101', 'seller-a', 'outfit', 'Lehenga', 'Sindoor Zardozi Lehenga', 112000, 'Sindoor Red', ['Wedding / Pheras', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('o-102', 'SMP-O102', 'seller-a', 'outfit', 'Lehenga', 'Sindoor Raw-Silk Bridal Lehenga', 84000, 'Sindoor Red', ['Wedding / Pheras', 'Reception', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('o-103', 'SMP-O103', 'seller-a', 'outfit', 'Anarkali', 'Ivory Zardozi Bridal Anarkali', 74000, 'Ivory & Gold', ['Wedding / Pheras', 'Reception', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic']),
  makeProduct('o-104', 'SMP-O104', 'seller-b', 'outfit', 'Saree', 'Tissue Ivory Silk Saree', 62000, 'Ivory & Gold', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Handloom Silk', 'Regal Heritage', 'Minimalist Modern']),
  makeProduct('o-105', 'SMP-O105', 'seller-e', 'outfit', 'Saree', 'Sindoor Banarasi Bridal Saree', 56000, 'Sindoor Red', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Handloom Silk', 'Regal Heritage']),
  makeProduct('o-106', 'SMP-O106', 'seller-b', 'outfit', 'Lehenga', 'Ivory & Gota Heritage Lehenga', 94000, 'Ivory & Gold', ['Wedding / Pheras', 'Sangeet', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('o-107', 'SMP-O107', 'seller-a', 'outfit', 'Lehenga', 'Blush Chikankari & Pearl Lehenga', 88000, 'Blush Pastel', ['Wedding / Pheras', 'Sangeet', 'Reception'], ['Pastel Romantic', 'Minimalist Modern']),
  makeProduct('o-108', 'SMP-O108', 'seller-d', 'outfit', 'Sharara', 'Emerald Gota-Patti Sharara', 38000, 'Emerald Green', ['Mehendi', 'Sangeet', 'Festive / Puja'], ['Boho Festive', 'Dance-Friendly']),
  makeProduct('o-109', 'SMP-O109', 'seller-b', 'outfit', 'Cape Set', 'Midnight Sequin Drape Gown', 54000, 'Midnight Blue', ['Cocktail', 'Sangeet', 'Reception'], ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly']),
  makeProduct('o-110', 'SMP-O110', 'seller-d', 'outfit', 'Anarkali', 'Marigold Mirrorwork Anarkali', 26500, 'Marigold Yellow', ['Haldi', 'Mehendi', 'Festive / Puja'], ['Boho Festive', 'Dance-Friendly']),
  makeProduct('o-111', 'SMP-O111', 'seller-c', 'outfit', 'Saree', 'Wine Velvet Heritage Lehenga', 105000, 'Wine Plum', ['Wedding / Pheras', 'Reception', 'Sangeet'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('o-112', 'SMP-O112', 'seller-c', 'outfit', 'Saree', 'Champagne Pre-Draped Saree', 44000, 'Champagne Gold', ['Cocktail', 'Reception', 'Sangeet'], ['Shimmer & Sequin', 'Minimalist Modern']),
  makeProduct('o-113', 'SMP-O113', 'seller-d', 'outfit', 'Kurta Set', 'Sage Organza Gharara Set', 22000, 'Sage Mint', ['Mehendi', 'Haldi', 'Festive / Puja'], ['Pastel Romantic', 'Boho Festive', 'Dance-Friendly']),
  makeProduct('o-114', 'SMP-O114', 'seller-e', 'outfit', 'Lehenga', 'Rani Banarasi Brocade Lehenga', 76000, 'Rani Pink', ['Sangeet', 'Wedding / Pheras', 'Mehendi'], ['Handloom Silk', 'Regal Heritage']),
  makeProduct('o-115', 'SMP-O115', 'seller-b', 'outfit', 'Indo-Western', 'Onyx & Gold Embroidered Jacket Set', 49500, 'Black Onyx', ['Cocktail', 'Sangeet', 'Reception'], ['Minimalist Modern', 'Shimmer & Sequin']),
  makeProduct('o-116', 'SMP-O116', 'seller-c', 'outfit', 'Lehenga', 'Coral Peach Silk Festive Lehenga', 64000, 'Coral Peach', ['Mehendi', 'Sangeet', 'Wedding / Pheras', 'Festive / Puja'], ['Pastel Romantic', 'Regal Heritage', 'Dance-Friendly']),
  makeProduct('o-117', 'SMP-O117', 'seller-e', 'outfit', 'Saree', 'Ivory & Gold Kanjeevaram Classic', 58000, 'Ivory & Gold', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('o-118', 'SMP-O118', 'seller-d', 'outfit', 'Lehenga', 'Sindoor Festive Silk Lehenga', 71000, 'Sindoor Red', ['Wedding / Pheras', 'Reception', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi']),

  // JEWELLERY
  makeProduct('j-201', 'SMP-J201', 'seller-c', 'jewellery', 'Choker Set', 'Polki & Meenakari Choker Set', 28000, 'Ivory & Gold', ['Wedding / Pheras', 'Reception', 'Sangeet'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('j-202', 'SMP-J202', 'seller-e', 'jewellery', 'Temple Set', 'Antique Temple Gold Kemp Necklace', 14800, 'Sindoor Red', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('j-203', 'SMP-J203', 'seller-a', 'jewellery', 'Chandbali Set', 'Ivory Kundan Chaandbali Set', 11500, 'Ivory & Gold', ['Wedding / Pheras', 'Sangeet', 'Festive / Puja', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic']),
  makeProduct('j-204', 'SMP-J204', 'seller-a', 'jewellery', 'Rani Haar', 'Pearl & Ruby Jadau Haar', 24500, 'Sindoor Red', ['Wedding / Pheras', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('j-205', 'SMP-J205', 'seller-b', 'jewellery', 'Choker Set', 'Gold & Ivory Kundan Collar', 17500, 'Ivory & Gold', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Regal Heritage', 'Handloom Silk', 'Heirloom Zardozi']),
  makeProduct('j-206', 'SMP-J206', 'seller-b', 'jewellery', 'Passa & Jhumka', 'Crimson Meena Jhumka Set', 9800, 'Sindoor Red', ['Wedding / Pheras', 'Sangeet', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('j-207', 'SMP-J207', 'seller-c', 'jewellery', 'Necklace', 'Emerald Drop Kundan Haar', 22500, 'Emerald Green', ['Wedding / Pheras', 'Mehendi', 'Festive / Puja'], ['Regal Heritage', 'Handloom Silk', 'Boho Festive']),
  makeProduct('j-208', 'SMP-J208', 'seller-a', 'jewellery', 'Chandbali', 'Pastel Pearl Chandbalis', 9500, 'Blush Pastel', ['Mehendi', 'Haldi', 'Sangeet', 'Festive / Puja', 'Wedding / Pheras'], ['Pastel Romantic', 'Boho Festive', 'Minimalist Modern']),
  makeProduct('j-209', 'SMP-J209', 'seller-c', 'jewellery', 'Choker Set', 'Champagne Zircon Set', 16500, 'Champagne Gold', ['Cocktail', 'Reception', 'Sangeet', 'Wedding / Pheras'], ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly', 'Regal Heritage']),
  makeProduct('j-210', 'SMP-J210', 'seller-d', 'jewellery', 'Jhumkas', 'Marigold Floral Drop Jhumkas', 4200, 'Marigold Yellow', ['Haldi', 'Mehendi', 'Festive / Puja'], ['Boho Festive', 'Dance-Friendly', 'Handloom Silk']),
  makeProduct('j-211', 'SMP-J211', 'seller-d', 'jewellery', 'Choker Set', 'Gold Pearl Bridal Collar', 13900, 'Ivory & Gold', ['Wedding / Pheras', 'Reception', 'Sangeet', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi', 'Minimalist Modern']),
  makeProduct('j-212', 'SMP-J212', 'seller-e', 'jewellery', 'Haar', 'Ivory Kemp Layered Necklace', 18200, 'Ivory & Gold', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi']),

  // FOOTWEAR
  makeProduct('f-301', 'SMP-F301', 'seller-d', 'footwear', 'Jutti', 'Crimson Silk Bridal Jutti', 4800, 'Sindoor Red', ['Wedding / Pheras', 'Festive / Puja', 'Sangeet', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi', 'Dance-Friendly']),
  makeProduct('f-302', 'SMP-F302', 'seller-a', 'footwear', 'Mojari', 'Ivory Zardozi Bridal Mojaris', 4500, 'Ivory & Gold', ['Wedding / Pheras', 'Reception', 'Festive / Puja', 'Sangeet'], ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic']),
  makeProduct('f-303', 'SMP-F303', 'seller-e', 'footwear', 'Kolhapuri', 'Gold Kolhapuri Wedges', 5400, 'Ivory & Gold', ['Haldi', 'Mehendi', 'Festive / Puja', 'Wedding / Pheras'], ['Handloom Silk', 'Boho Festive', 'Dance-Friendly', 'Regal Heritage']),
  makeProduct('f-304', 'SMP-F304', 'seller-a', 'footwear', 'Wedges', 'Sindoor Velvet Bridal Wedges', 5800, 'Sindoor Red', ['Wedding / Pheras', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('f-305', 'SMP-F305', 'seller-b', 'footwear', 'Jutti', 'Pearl & Dabka Ivory Jutti', 4400, 'Ivory & Gold', ['Wedding / Pheras', 'Sangeet', 'Festive / Puja', 'Reception'], ['Regal Heritage', 'Handloom Silk', 'Minimalist Modern', 'Heirloom Zardozi']),
  makeProduct('f-306', 'SMP-F306', 'seller-b', 'footwear', 'Heels', 'Crimson Zari Block Heels', 6200, 'Sindoor Red', ['Wedding / Pheras', 'Reception', 'Sangeet'], ['Regal Heritage', 'Handloom Silk', 'Heirloom Zardozi']),
  makeProduct('f-307', 'SMP-F307', 'seller-c', 'footwear', 'Heels', 'Champagne Block Heels', 6200, 'Champagne Gold', ['Cocktail', 'Reception', 'Sangeet', 'Wedding / Pheras'], ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly', 'Regal Heritage']),
  makeProduct('f-308', 'SMP-F308', 'seller-d', 'footwear', 'Jutti', 'Blush Ghungroo Jutti', 4200, 'Blush Pastel', ['Mehendi', 'Haldi', 'Sangeet', 'Festive / Puja'], ['Pastel Romantic', 'Dance-Friendly', 'Boho Festive']),
  makeProduct('f-309', 'SMP-F309', 'seller-d', 'footwear', 'Jutti', 'Marigold Mirrorwork Jutti', 3600, 'Marigold Yellow', ['Haldi', 'Mehendi', 'Festive / Puja'], ['Boho Festive', 'Dance-Friendly', 'Handloom Silk']),
  makeProduct('f-310', 'SMP-F310', 'seller-c', 'footwear', 'Jutti', 'Ivory Pearl Festive Jutti', 4900, 'Ivory & Gold', ['Wedding / Pheras', 'Mehendi', 'Sangeet', 'Festive / Puja', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic']),
  makeProduct('f-311', 'SMP-F311', 'seller-e', 'footwear', 'Mojari', 'Sindoor Silk Classic Mojari', 4600, 'Sindoor Red', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('f-312', 'SMP-F312', 'seller-a', 'footwear', 'Jutti', 'Ivory Gota Silk Jutti', 4100, 'Ivory & Gold', ['Wedding / Pheras', 'Sangeet', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic']),

  // BAGS
  makeProduct('b-401', 'SMP-B401', 'seller-a', 'bag', 'Potli', 'Zardozi Maroon Silk Potli', 5500, 'Sindoor Red', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('b-402', 'SMP-B402', 'seller-b', 'bag', 'Batua', 'Sindoor Velvet Batua', 4200, 'Sindoor Red', ['Wedding / Pheras', 'Reception', 'Sangeet', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi', 'Handloom Silk']),
  makeProduct('b-403', 'SMP-B403', 'seller-a', 'bag', 'Potli', 'Ivory Pearl-Tassel Potli', 4900, 'Ivory & Gold', ['Wedding / Pheras', 'Mehendi', 'Festive / Puja', 'Sangeet', 'Reception'], ['Pastel Romantic', 'Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('b-404', 'SMP-B404', 'seller-d', 'bag', 'Potli', 'Ivory Gota & Kundan Potli', 4600, 'Ivory & Gold', ['Wedding / Pheras', 'Reception', 'Festive / Puja', 'Mehendi'], ['Regal Heritage', 'Heirloom Zardozi', 'Boho Festive']),
  makeProduct('b-405', 'SMP-B405', 'seller-e', 'bag', 'Clutch', 'Sindoor Silk Brocade Box Clutch', 5200, 'Sindoor Red', ['Wedding / Pheras', 'Reception', 'Sangeet', 'Festive / Puja'], ['Regal Heritage', 'Handloom Silk', 'Heirloom Zardozi']),
  makeProduct('b-406', 'SMP-B406', 'seller-b', 'bag', 'Batua', 'Ivory Tissue Bridal Batua', 5900, 'Ivory & Gold', ['Wedding / Pheras', 'Reception', 'Festive / Puja'], ['Regal Heritage', 'Minimalist Modern', 'Heirloom Zardozi']),
  makeProduct('b-407', 'SMP-B407', 'seller-c', 'bag', 'Clutch', 'Champagne Minaudière Clutch', 7200, 'Champagne Gold', ['Cocktail', 'Reception', 'Sangeet', 'Wedding / Pheras'], ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly', 'Regal Heritage']),
  makeProduct('b-408', 'SMP-B408', 'seller-d', 'bag', 'Potli', 'Emerald Mirror Potli', 4200, 'Emerald Green', ['Mehendi', 'Sangeet', 'Festive / Puja'], ['Boho Festive', 'Dance-Friendly', 'Handloom Silk']),
  makeProduct('b-409', 'SMP-B409', 'seller-d', 'bag', 'Potli', 'Marigold Gota-Patti Potli', 3400, 'Marigold Yellow', ['Haldi', 'Mehendi', 'Festive / Puja'], ['Boho Festive', 'Dance-Friendly', 'Handloom Silk']),
  makeProduct('b-410', 'SMP-B410', 'seller-c', 'bag', 'Potli', 'Ivory Zari Tassel Potli', 5100, 'Ivory & Gold', ['Wedding / Pheras', 'Reception', 'Sangeet', 'Festive / Puja'], ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic']),
  makeProduct('b-411', 'SMP-B411', 'seller-e', 'bag', 'Potli', 'Gold Brocade Silk Potli', 4400, 'Ivory & Gold', ['Wedding / Pheras', 'Festive / Puja', 'Reception'], ['Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi']),
  makeProduct('b-412', 'SMP-B412', 'seller-a', 'bag', 'Clutch', 'Sindoor Beaded Box Clutch', 5300, 'Sindoor Red', ['Wedding / Pheras', 'Reception', 'Sangeet'], ['Regal Heritage', 'Heirloom Zardozi']),
];
