import type { CategoryKey, FeedbackKey, OutcomeChoice, SampleProductInput } from '../types';

export const BOOTSTRAP_ADMIN_EMAIL = 'pinakin.workmail@gmail.com';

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

export const FEEDBACK_OPTIONS: { key: FeedbackKey; label: string }[] = [
  { key: 'price', label: 'Price — Too expensive' },
  { key: 'colour', label: 'Colour — Wrong colour(s)' },
  { key: 'style', label: 'Style — Wrong style vibe' },
];

export const OUTCOME_REASONS: Record<OutcomeChoice, string[]> = {
  bought: [
    'Loved the complete look',
    'Family approved',
    'Customised / altered in-store',
    'Great value within budget',
  ],
  not_bought: [
    'Over preferred price',
    "Colour or style didn't click",
    'Needs family consultation',
    'Size / availability issue',
    'Just browsing',
  ],
};

export const SAMPLE_PRODUCTS: SampleProductInput[] = [
  // OUTFITS
  { sku: 'O-101', category: 'outfit', subtype: 'Lehenga', name: 'Aanya Sindoor Zardozi Lehenga', price: 118000, color: 'Sindoor Red', rack: 'Bridal Bay A-01', occasions: ['Wedding / Pheras', 'Reception'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-111', category: 'outfit', subtype: 'Lehenga', name: 'Meher Sindoor Raw-Silk Bridal Lehenga', price: 84000, color: 'Sindoor Red', rack: 'Bridal Bay A-02', occasions: ['Wedding / Pheras', 'Reception', 'Festive / Puja'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-112', category: 'outfit', subtype: 'Anarkali', name: 'Noor Ivory Zardozi Bridal Anarkali', price: 74000, color: 'Ivory & Gold', rack: 'Bridal Bay A-04', occasions: ['Wedding / Pheras', 'Reception', 'Festive / Puja'], styles: ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'O-104', category: 'outfit', subtype: 'Saree', name: 'Kanjeevaram Tissue Ivory Saree', price: 62000, color: 'Ivory & Gold', rack: 'Silk Vault D-02', occasions: ['Wedding / Pheras', 'Festive / Puja', 'Reception'], styles: ['Handloom Silk', 'Regal Heritage', 'Minimalist Modern'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-115', category: 'outfit', subtype: 'Saree', name: 'Vaidehi Sindoor Banarasi Bridal Saree', price: 56000, color: 'Sindoor Red', rack: 'Silk Vault D-05', occasions: ['Wedding / Pheras', 'Festive / Puja', 'Reception'], styles: ['Handloom Silk', 'Regal Heritage'], available: true, stockCheckedAt: '2026-12-26' },
  { sku: 'O-116', category: 'outfit', subtype: 'Lehenga', name: 'Aarzoo Ivory & Gota Heritage Lehenga', price: 94000, color: 'Ivory & Gold', rack: 'Bridal Bay A-08', occasions: ['Wedding / Pheras', 'Sangeet', 'Reception'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-102', category: 'outfit', subtype: 'Lehenga', name: 'Zoya Blush Chikankari & Pearl Lehenga', price: 88000, color: 'Blush Pastel', rack: 'Pastel Alcove B-04', occasions: ['Wedding / Pheras', 'Sangeet', 'Reception'], styles: ['Pastel Romantic', 'Minimalist Modern'], available: true, stockCheckedAt: '2026-12-25' },
  { sku: 'O-103', category: 'outfit', subtype: 'Sharara', name: 'Meher Emerald Gota-Patti Sharara', price: 38000, color: 'Emerald Green', rack: 'Festive Wall C-08', occasions: ['Mehendi', 'Sangeet', 'Festive / Puja'], styles: ['Boho Festive', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-105', category: 'outfit', subtype: 'Cape Set', name: 'Tara Midnight Sequin Drape Gown', price: 54000, color: 'Midnight Blue', rack: 'Cocktail Row E-03', occasions: ['Cocktail', 'Sangeet', 'Reception'], styles: ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'O-106', category: 'outfit', subtype: 'Anarkali', name: 'Suraj Marigold Mirrorwork Anarkali', price: 26500, color: 'Marigold Yellow', rack: 'Haldi Edit F-01', occasions: ['Haldi', 'Mehendi', 'Festive / Puja'], styles: ['Boho Festive', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-107', category: 'outfit', subtype: 'Lehenga', name: 'Noor Wine Velvet Heritage Lehenga', price: 145000, color: 'Wine Plum', rack: 'Bridal Bay A-06', occasions: ['Wedding / Pheras', 'Reception', 'Sangeet'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-24' },
  { sku: 'O-108', category: 'outfit', subtype: 'Saree', name: 'Ruhani Champagne Pre-Draped Saree', price: 44000, color: 'Champagne Gold', rack: 'Cocktail Row E-07', occasions: ['Cocktail', 'Reception', 'Sangeet'], styles: ['Shimmer & Sequin', 'Minimalist Modern'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-109', category: 'outfit', subtype: 'Kurta Set', name: 'Ira Sage Organza Gharara Set', price: 22000, color: 'Sage Mint', rack: 'Festive Wall C-11', occasions: ['Mehendi', 'Haldi', 'Festive / Puja'], styles: ['Pastel Romantic', 'Boho Festive', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'O-110', category: 'outfit', subtype: 'Lehenga', name: 'Kavya Rani Banarasi Brocade Lehenga', price: 76000, color: 'Rani Pink', rack: 'Silk Vault D-09', occasions: ['Sangeet', 'Wedding / Pheras', 'Mehendi'], styles: ['Handloom Silk', 'Regal Heritage'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'O-113', category: 'outfit', subtype: 'Indo-Western', name: 'Nyx Onyx & Gold Embroidered Jacket Set', price: 49500, color: 'Black Onyx', rack: 'Cocktail Row E-10', occasions: ['Cocktail', 'Sangeet', 'Reception'], styles: ['Minimalist Modern', 'Shimmer & Sequin'], available: true, stockCheckedAt: '2026-12-28' },

  // JEWELLERY
  { sku: 'J-201', category: 'jewellery', subtype: 'Choker Set', name: 'Rajwada Polki & Meenakari Choker Set', price: 28000, color: 'Ivory & Gold', rack: 'Jewellery Vault J-01', occasions: ['Wedding / Pheras', 'Reception', 'Sangeet'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'J-206', category: 'jewellery', subtype: 'Temple Set', name: 'Kaveri Antique Temple Gold Kemp Necklace', price: 14800, color: 'Sindoor Red', rack: 'Jewellery Vault J-06', occasions: ['Wedding / Pheras', 'Festive / Puja', 'Reception'], styles: ['Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'J-209', category: 'jewellery', subtype: 'Chandbali Set', name: 'Noorani Ivory Kundan Chaandbali Set', price: 11500, color: 'Ivory & Gold', rack: 'Jewellery Vault J-02', occasions: ['Wedding / Pheras', 'Sangeet', 'Festive / Puja', 'Reception'], styles: ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'J-210', category: 'jewellery', subtype: 'Rani Haar', name: 'Maharani Pearl & Ruby Jadau Haar', price: 24500, color: 'Sindoor Red', rack: 'Jewellery Vault J-03', occasions: ['Wedding / Pheras', 'Reception'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'J-211', category: 'jewellery', subtype: 'Choker Set', name: 'Deccan Gold & Ivory Kundan Collar', price: 17500, color: 'Ivory & Gold', rack: 'Jewellery Vault J-05', occasions: ['Wedding / Pheras', 'Festive / Puja', 'Reception'], styles: ['Regal Heritage', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-26' },
  { sku: 'J-212', category: 'jewellery', subtype: 'Passa & Jhumka', name: 'Zardozi Crimson Meena Jhumka Set', price: 9800, color: 'Sindoor Red', rack: 'Jewellery Counter J-07', occasions: ['Wedding / Pheras', 'Sangeet', 'Festive / Puja'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'J-202', category: 'jewellery', subtype: 'Necklace', name: 'Nizam Emerald Drop Kundan Haar', price: 22500, color: 'Emerald Green', rack: 'Jewellery Vault J-04', occasions: ['Wedding / Pheras', 'Mehendi', 'Festive / Puja'], styles: ['Regal Heritage', 'Handloom Silk', 'Boho Festive'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'J-203', category: 'jewellery', subtype: 'Chandbali', name: 'Maya Pastel Pearl Chandbalis', price: 9500, color: 'Blush Pastel', rack: 'Jewellery Counter J-08', occasions: ['Mehendi', 'Haldi', 'Sangeet', 'Festive / Puja', 'Wedding / Pheras'], styles: ['Pastel Romantic', 'Boho Festive', 'Minimalist Modern'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'J-204', category: 'jewellery', subtype: 'Choker Set', name: 'Sienna Champagne Zircon Set', price: 16500, color: 'Champagne Gold', rack: 'Jewellery Counter J-11', occasions: ['Cocktail', 'Reception', 'Sangeet'], styles: ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'J-205', category: 'jewellery', subtype: 'Jhumkas', name: 'Phoolkari Marigold Floral Drops', price: 4200, color: 'Marigold Yellow', rack: 'Haldi Tray J-14', occasions: ['Haldi', 'Mehendi', 'Festive / Puja'], styles: ['Boho Festive', 'Dance-Friendly', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-28' },

  // FOOTWEAR
  { sku: 'F-301', category: 'footwear', subtype: 'Jutti', name: 'Zari Crimson Silk Bridal Jutti', price: 4800, color: 'Sindoor Red', rack: 'Footwear Wall F-02', occasions: ['Wedding / Pheras', 'Festive / Puja', 'Sangeet', 'Reception'], styles: ['Regal Heritage', 'Heirloom Zardozi', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'F-308', category: 'footwear', subtype: 'Mojari', name: 'Royal Ivory Zardozi Bridal Mojaris', price: 4500, color: 'Ivory & Gold', rack: 'Footwear Wall F-03', occasions: ['Wedding / Pheras', 'Reception', 'Festive / Puja', 'Sangeet'], styles: ['Regal Heritage', 'Heirloom Zardozi', 'Pastel Romantic'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'F-304', category: 'footwear', subtype: 'Kolhapuri', name: 'Sona Gold Kolhapuri Wedges', price: 5400, color: 'Ivory & Gold', rack: 'Footwear Wall F-09', occasions: ['Haldi', 'Mehendi', 'Festive / Puja', 'Wedding / Pheras'], styles: ['Handloom Silk', 'Boho Festive', 'Dance-Friendly', 'Regal Heritage'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'F-309', category: 'footwear', subtype: 'Wedges', name: 'Padma Sindoor Velvet Bridal Wedges', price: 5800, color: 'Sindoor Red', rack: 'Footwear Wall F-04', occasions: ['Wedding / Pheras', 'Reception'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'F-310', category: 'footwear', subtype: 'Jutti', name: 'Noor Pearl & Dabka Ivory Jutti', price: 4400, color: 'Ivory & Gold', rack: 'Footwear Wall F-06', occasions: ['Wedding / Pheras', 'Sangeet', 'Festive / Puja'], styles: ['Regal Heritage', 'Handloom Silk', 'Minimalist Modern'], available: true, stockCheckedAt: '2026-12-26' },
  { sku: 'F-311', category: 'footwear', subtype: 'Heels', name: 'Begum Crimson Zari Block Heels', price: 6200, color: 'Sindoor Red', rack: 'Footwear Wall F-08', occasions: ['Wedding / Pheras', 'Reception', 'Sangeet'], styles: ['Regal Heritage', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'F-302', category: 'footwear', subtype: 'Heels', name: 'Aurelia Champagne Block Heels', price: 6200, color: 'Champagne Gold', rack: 'Footwear Wall F-05', occasions: ['Cocktail', 'Reception', 'Sangeet', 'Wedding / Pheras'], styles: ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'F-303', category: 'footwear', subtype: 'Jutti', name: 'Gulab Blush Ghungroo Jutti', price: 4200, color: 'Blush Pastel', rack: 'Footwear Wall F-07', occasions: ['Mehendi', 'Haldi', 'Sangeet', 'Festive / Puja'], styles: ['Pastel Romantic', 'Dance-Friendly', 'Boho Festive'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'F-307', category: 'footwear', subtype: 'Jutti', name: 'Kesar Marigold Mirrorwork Jutti', price: 3600, color: 'Marigold Yellow', rack: 'Footwear Wall F-14', occasions: ['Haldi', 'Mehendi', 'Festive / Puja'], styles: ['Boho Festive', 'Dance-Friendly', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-28' },

  // BAGS
  { sku: 'B-401', category: 'bag', subtype: 'Potli', name: 'Begum Zardozi Maroon Silk Potli', price: 5500, color: 'Sindoor Red', rack: 'Accessories Rack K-01', occasions: ['Wedding / Pheras', 'Festive / Puja', 'Reception'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'B-408', category: 'bag', subtype: 'Batua', name: 'Shahi Sindoor Velvet Batua', price: 4200, color: 'Sindoor Red', rack: 'Accessories Rack K-02', occasions: ['Wedding / Pheras', 'Reception', 'Sangeet', 'Festive / Puja'], styles: ['Regal Heritage', 'Heirloom Zardozi', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'B-402', category: 'bag', subtype: 'Potli', name: 'Sitara Ivory Pearl-Tassel Potli', price: 4900, color: 'Ivory & Gold', rack: 'Accessories Rack K-03', occasions: ['Wedding / Pheras', 'Mehendi', 'Festive / Puja', 'Sangeet', 'Reception'], styles: ['Pastel Romantic', 'Handloom Silk', 'Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'B-409', category: 'bag', subtype: 'Potli', name: 'Aanya Ivory Gota & Kundan Potli', price: 4600, color: 'Ivory & Gold', rack: 'Accessories Rack K-04', occasions: ['Wedding / Pheras', 'Reception', 'Festive / Puja'], styles: ['Regal Heritage', 'Heirloom Zardozi'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'B-410', category: 'bag', subtype: 'Clutch', name: 'Rani-Sindoor Silk Brocade Box Clutch', price: 5200, color: 'Sindoor Red', rack: 'Accessories Rack K-07', occasions: ['Wedding / Pheras', 'Reception', 'Sangeet'], styles: ['Regal Heritage', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-26' },
  { sku: 'B-411', category: 'bag', subtype: 'Batua', name: 'Kundan Ivory Tissue Bridal Batua', price: 5900, color: 'Ivory & Gold', rack: 'Accessories Rack K-10', occasions: ['Wedding / Pheras', 'Reception'], styles: ['Regal Heritage', 'Minimalist Modern'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'B-403', category: 'bag', subtype: 'Clutch', name: 'Luxe Champagne Minaudière', price: 7200, color: 'Champagne Gold', rack: 'Accessories Rack K-05', occasions: ['Cocktail', 'Reception', 'Sangeet'], styles: ['Minimalist Modern', 'Shimmer & Sequin', 'Dance-Friendly'], available: true, stockCheckedAt: '2026-12-28' },
  { sku: 'B-404', category: 'bag', subtype: 'Potli', name: 'Bagh Emerald Mirror Potli', price: 4200, color: 'Emerald Green', rack: 'Accessories Rack K-06', occasions: ['Mehendi', 'Sangeet', 'Festive / Puja'], styles: ['Boho Festive', 'Dance-Friendly', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-27' },
  { sku: 'B-407', category: 'bag', subtype: 'Potli', name: 'Genda Marigold Gota-Patti Potli', price: 3400, color: 'Marigold Yellow', rack: 'Accessories Rack K-11', occasions: ['Haldi', 'Mehendi', 'Festive / Puja'], styles: ['Boho Festive', 'Dance-Friendly', 'Handloom Silk'], available: true, stockCheckedAt: '2026-12-28' },
];
