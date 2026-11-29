/**
 * Retail OS sample catalogues. A retail business gets the set that fits its
 * sub-industry (an appliance store sees TVs and fridges, a tile shop sees
 * tiles and paint), so the demo reads as that trade. Prices are selling
 * prices including GST (Indian MRP style); costs are worked out from them.
 */
import { RetailProductType } from '@prisma/client';

export type ThemeKey = 'electronics' | 'fashion' | 'home' | 'building' | 'general';

export interface ProductSpec {
  key: string;
  name: string;
  /** Sub-category (its parent comes from Theme.categories). */
  sub: string;
  brand: string;
  type?: RetailProductType;
  unit?: string;
  hsn: string;
  gst: number;
  price: number;
  mrp?: number;
  reorder: number;
  /** Opening stock at the main store (the second store gets ~60%, the warehouse ~150%). */
  open: number;
  /** How often it sells, relative to the others. */
  pop: number;
  desc: string;
  attrs?: Record<string, string>;
  /** One option with its values: [label, selling price (defaults to `price`)]. */
  variants?: { option: string; values: [string, number?][] };
  /** Serial / IMEI tracked: serial numbers start with this prefix. */
  serial?: string;
  /** Batch & expiry tracked. */
  batch?: boolean;
  /** 'low': a little stock left; 'out': sold out, a purchase order is on the way. */
  scarce?: 'low' | 'out';
  /** Sold in fractions (kg, m): quantity range per sale. */
  qty?: [number, number, number];
}

export interface Theme {
  key: ThemeKey;
  sku: string;
  type: RetailProductType;
  /** Cost as a share of the pre-tax selling price. */
  margin: number;
  categories: Record<string, string[]>;
  products: ProductSpec[];
  suppliers: [name: string, contact: string, city: string, termsDays: number][];
  wholesale: [company: string, contact: string];
  /** What a defective-item complaint sounds like in this trade. */
  defect: string;
}

const ELECTRONICS: Theme = {
  key: 'electronics',
  sku: 'EL',
  type: 'ELECTRONICS',
  margin: 0.84,
  categories: {
    'Televisions & Audio': ['LED TVs', 'Soundbars & Home Theatre'],
    'Large Appliances': ['Refrigerators', 'Washing Machines', 'Air Conditioners'],
    'Kitchen Appliances': ['Mixer Grinders', 'Microwave Ovens'],
    'Home Essentials': ['Fans & Lighting', 'Water Purifiers', 'Small Appliances', 'Batteries & Accessories'],
  },
  products: [
    { key: 'tv43', name: 'Samsung 43" Crystal 4K Smart LED TV', sub: 'LED TVs', brand: 'Samsung', hsn: '85287217', gst: 18, price: 32990, mrp: 41900, reorder: 3, open: 8, pop: 5, serial: 'SM43K', desc: '108 cm 4K UHD smart TV with Tizen, 3 HDMI ports and 20 W speakers.', attrs: { Warranty: '1 year + 1 year on panel', 'Screen size': '108 cm (43")' } },
    { key: 'tv55', name: 'Sony Bravia 55" 4K Google TV', sub: 'LED TVs', brand: 'Sony', hsn: '85287217', gst: 18, price: 64990, mrp: 79900, reorder: 2, open: 4, pop: 2, serial: 'SB55X', desc: '139 cm 4K HDR Google TV with Dolby Audio and voice remote.', attrs: { Warranty: '1 year', 'Screen size': '139 cm (55")' } },
    { key: 'sbar', name: 'Sony HT-S20R 5.1 Ch Soundbar', sub: 'Soundbars & Home Theatre', brand: 'Sony', hsn: '85182200', gst: 18, price: 13990, mrp: 17990, reorder: 2, open: 6, pop: 2, desc: '400 W real 5.1 channel soundbar with subwoofer and rear speakers.' },
    { key: 'fridge', name: 'LG 260 L 3-Star Frost-Free Double Door Refrigerator', sub: 'Refrigerators', brand: 'LG', hsn: '84182100', gst: 18, price: 27490, mrp: 34999, reorder: 2, open: 5, pop: 3, serial: 'LGRF26', desc: 'Smart inverter compressor, door cooling+ and toughened glass shelves.', attrs: { Warranty: '1 year, compressor 10 years' } },
    { key: 'wash', name: 'Whirlpool 7 kg 5-Star Front Load Washing Machine', sub: 'Washing Machines', brand: 'Whirlpool', hsn: '84501100', gst: 18, price: 29990, mrp: 38500, reorder: 2, open: 5, pop: 2, serial: 'WPFL7', desc: 'Inbuilt heater, steam wash and 15 wash programmes.', attrs: { Warranty: '2 years, motor 10 years' } },
    { key: 'ac', name: 'Voltas 1.5 Ton 3-Star Inverter Split AC', sub: 'Air Conditioners', brand: 'Voltas', hsn: '84151010', gst: 18, price: 36990, mrp: 52990, reorder: 3, open: 2, pop: 2, serial: 'VLAC15', scarce: 'low', desc: 'Copper condenser, 4-in-1 adjustable cooling, stabiliser-free operation.', attrs: { Warranty: '1 year, compressor 5 years' } },
    { key: 'mixer', name: 'Preethi Zodiac 750 W Mixer Grinder (5 jars)', sub: 'Mixer Grinders', brand: 'Preethi', hsn: '85094010', gst: 18, price: 6499, mrp: 8999, reorder: 4, open: 12, pop: 6, desc: '750 W motor with master chef jar, juicer and 3 stainless steel jars.' },
    { key: 'micro', name: 'Samsung 23 L Solo Microwave Oven', sub: 'Microwave Ovens', brand: 'Samsung', hsn: '85165000', gst: 18, price: 6290, mrp: 7990, reorder: 3, open: 8, pop: 3, desc: 'Ceramic enamel cavity, quick defrost and child lock.' },
    { key: 'fan', name: 'Havells Efficiencia Neo 1200 mm BLDC Ceiling Fan', sub: 'Fans & Lighting', brand: 'Havells', hsn: '84145110', gst: 18, price: 3999, mrp: 5999, reorder: 6, open: 20, pop: 6, desc: '5-star rated 28 W BLDC fan with remote.', variants: { option: 'Colour', values: [['Pearl White'], ['Brown'], ['Matt Black', 4199]] } },
    { key: 'bulb', name: 'Philips Stellar Bright LED Bulb (B22)', sub: 'Fans & Lighting', brand: 'Philips', hsn: '85395000', gst: 18, price: 99, reorder: 30, open: 120, pop: 9, desc: 'Cool day light LED bulb, 2 year warranty.', variants: { option: 'Wattage', values: [['9 W', 99], ['12 W', 149], ['15 W', 199]] } },
    { key: 'ro', name: 'Kent Grand Plus RO + UV + UF Water Purifier', sub: 'Water Purifiers', brand: 'Kent', hsn: '84212120', gst: 18, price: 16500, mrp: 19500, reorder: 2, open: 0, pop: 2, scarce: 'out', desc: '8 L storage, TDS controller and mineral retention.' },
    { key: 'iron', name: 'Philips GC1905 1440 W Steam Iron', sub: 'Small Appliances', brand: 'Philips', hsn: '85164000', gst: 18, price: 1799, mrp: 2195, reorder: 5, open: 15, pop: 5, desc: 'Non-stick soleplate, steam burst and spray.' },
    { key: 'batt', name: 'Duracell AA Alkaline Batteries (Pack of 4)', sub: 'Batteries & Accessories', brand: 'Duracell', unit: 'pack', hsn: '85061000', gst: 18, price: 199, reorder: 25, open: 80, pop: 8, batch: true, desc: 'Long-lasting alkaline AA cells.' },
  ],
  suppliers: [
    ['Southern Appliances Distributors', 'R. Venkatesh', 'Chennai', 30],
    ['Metro Electronics Agencies', 'Ashok Jain', 'Chennai', 15],
    ['Coolair HVAC Traders', 'Imran Khan', 'Bengaluru', 21],
  ],
  wholesale: ['Sri Balaji Electricals', 'Balaji R'],
  defect: 'stopped working within a week',
};

const FASHION: Theme = {
  key: 'fashion',
  sku: 'FA',
  type: 'FASHION',
  margin: 0.6,
  categories: {
    Men: ['Shirts', 'T-Shirts', 'Trousers'],
    Women: ['Kurtis', 'Sarees'],
    Accessories: ['Belts & Wallets', 'Fashion Jewellery', 'Sunglasses', 'Fragrances'],
    Footwear: ['Sports Shoes'],
  },
  products: [
    { key: 'shirt', name: "Men's Cotton Formal Shirt", sub: 'Shirts', brand: 'Peter England', hsn: '62052000', gst: 5, price: 1299, reorder: 10, open: 12, pop: 7, desc: 'Slim fit, 100% cotton, full sleeves.', variants: { option: 'Size', values: [['S'], ['M'], ['L'], ['XL'], ['XXL', 1399]] }, attrs: { Fabric: '100% cotton', Fit: 'Slim' } },
    { key: 'tee', name: "Men's Round-Neck Cotton T-Shirt", sub: 'T-Shirts', brand: 'Jockey', hsn: '61091000', gst: 5, price: 499, reorder: 15, open: 20, pop: 8, desc: 'Combed cotton, regular fit.', variants: { option: 'Size', values: [['S'], ['M'], ['L'], ['XL']] } },
    { key: 'chino', name: "Men's Slim Fit Stretch Chinos", sub: 'Trousers', brand: 'Allen Solly', hsn: '62034200', gst: 5, price: 1599, reorder: 8, open: 10, pop: 5, desc: 'Cotton-lycra stretch chinos.', variants: { option: 'Waist', values: [['30'], ['32'], ['34'], ['36']] } },
    { key: 'kurti', name: "Women's Printed Rayon Kurti", sub: 'Kurtis', brand: 'Biba', hsn: '62044390', gst: 5, price: 899, reorder: 10, open: 12, pop: 7, desc: 'Straight-cut printed rayon kurti, 3/4 sleeves.', variants: { option: 'Size', values: [['S'], ['M'], ['L'], ['XL']] } },
    { key: 'silk', name: 'Kanchipuram Pure Silk Saree', sub: 'Sarees', brand: 'Kanchi Weaves', type: 'FASHION', hsn: '50072010', gst: 5, price: 12500, mrp: 14500, reorder: 3, open: 2, pop: 2, scarce: 'low', desc: 'Pure mulberry silk with zari border and blouse piece.', attrs: { Fabric: 'Pure silk', Length: '6.2 m with blouse' } },
    { key: 'cotsaree', name: 'Chettinad Cotton Saree', sub: 'Sarees', brand: 'Kanchi Weaves', hsn: '52085190', gst: 5, price: 1450, reorder: 6, open: 25, pop: 4, desc: 'Handloom cotton saree with contrast border.' },
    { key: 'belt', name: "Men's Genuine Leather Belt", sub: 'Belts & Wallets', brand: 'Woodland', hsn: '42033000', gst: 18, price: 799, reorder: 6, open: 25, pop: 4, desc: 'Full-grain leather, pin buckle.' },
    { key: 'wallet', name: "Men's Leather Bi-fold Wallet", sub: 'Belts & Wallets', brand: 'Woodland', hsn: '42023120', gst: 18, price: 999, reorder: 6, open: 20, pop: 3, desc: 'Genuine leather with 6 card slots.' },
    { key: 'jhumka', name: 'Oxidised Silver Jhumka Earrings', sub: 'Fashion Jewellery', brand: 'Zaveri Pearls', type: 'JEWELLERY', hsn: '71171900', gst: 3, price: 349, reorder: 10, open: 40, pop: 5, desc: 'Lightweight oxidised jhumkas for daily and festive wear.' },
    { key: 'sun', name: 'Polarised Aviator Sunglasses', sub: 'Sunglasses', brand: 'Fastrack', hsn: '90041000', gst: 18, price: 1199, reorder: 4, open: 0, pop: 3, scarce: 'out', desc: 'UV400 polarised lenses, metal frame.' },
    { key: 'perfume', name: 'Skinn Eau de Parfum 100 ml', sub: 'Fragrances', brand: 'Titan Skinn', type: 'BEAUTY', hsn: '33030010', gst: 18, price: 1495, reorder: 5, open: 20, pop: 3, batch: true, desc: 'Long-lasting eau de parfum.' },
    { key: 'shoes', name: "Men's Running Shoes", sub: 'Sports Shoes', brand: 'Campus', hsn: '64041190', gst: 5, price: 1899, reorder: 6, open: 8, pop: 4, desc: 'Lightweight mesh upper, cushioned sole.', variants: { option: 'UK size', values: [['7'], ['8'], ['9'], ['10']] } },
  ],
  suppliers: [
    ['Tiruppur Knit Fashions', 'S. Kumaravel', 'Tiruppur', 30],
    ['Kanchi Silk Weavers Society', 'M. Sundaram', 'Kanchipuram', 15],
    ['Metro Lifestyle Distributors', 'Neha Arora', 'Bengaluru', 21],
  ],
  wholesale: ['Kumaran Garments', 'Kumaran P'],
  defect: 'has a stitching defect',
};

const HOME: Theme = {
  key: 'home',
  sku: 'HM',
  type: 'FURNITURE',
  margin: 0.7,
  categories: {
    'Living Room': ['Sofas', 'Coffee Tables'],
    Bedroom: ['Beds', 'Mattresses', 'Bed Linen'],
    Dining: ['Dining Sets'],
    'Decor & Furnishings': ['Curtains', 'Cushions & Rugs', 'Lamps & Clocks', 'Candles'],
  },
  products: [
    { key: 'sofa', name: '3-Seater Fabric Sofa', sub: 'Sofas', brand: 'HomeCraft', hsn: '94016100', gst: 18, price: 32999, mrp: 44999, reorder: 1, open: 3, pop: 2, desc: 'Solid wood frame, high-density foam, removable covers.', attrs: { Warranty: '3 years on frame' }, variants: { option: 'Colour', values: [['Slate Grey'], ['Navy Blue']] } },
    { key: 'ctable', name: 'Sheesham Wood Coffee Table', sub: 'Coffee Tables', brand: 'HomeCraft', hsn: '94036000', gst: 18, price: 8999, mrp: 11999, reorder: 2, open: 5, pop: 2, desc: 'Solid sheesham with a lower shelf, honey finish.' },
    { key: 'bed', name: 'Queen Size Engineered Wood Bed with Storage', sub: 'Beds', brand: 'HomeCraft', hsn: '94035010', gst: 18, price: 21999, mrp: 29999, reorder: 2, open: 1, pop: 2, scarce: 'low', desc: 'Hydraulic storage, walnut laminate.' },
    { key: 'mattress', name: 'Orthopaedic Memory Foam Mattress (6 inch)', sub: 'Mattresses', brand: 'SleepWell', hsn: '94042910', gst: 18, price: 9999, reorder: 2, open: 3, pop: 3, serial: 'SWMF', desc: 'Medium-firm memory foam, 10 year warranty.', variants: { option: 'Size', values: [['Single 72x36', 9999], ['Queen 78x60', 16999], ['King 78x72', 19999]] } },
    { key: 'dining', name: '6-Seater Solid Wood Dining Set', sub: 'Dining Sets', brand: 'HomeCraft', hsn: '94036000', gst: 18, price: 38999, reorder: 1, open: 0, pop: 1, scarce: 'out', desc: 'Table with 6 cushioned chairs, teak finish.' },
    { key: 'sheet', name: 'Cotton Double Bedsheet with 2 Pillow Covers', sub: 'Bed Linen', brand: 'Bombay Dyeing', hsn: '63022100', gst: 5, price: 1299, reorder: 10, open: 15, pop: 7, desc: '144 TC pure cotton, 90 x 100 inch.', variants: { option: 'Design', values: [['Floral Blue'], ['Ivory Stripes'], ['Mint Check']] } },
    { key: 'curtain', name: 'Blackout Door Curtains (Pair, 7 ft)', sub: 'Curtains', brand: "D'Decor", hsn: '63039200', gst: 5, price: 1899, reorder: 6, open: 20, pop: 4, desc: 'Room-darkening polyester with eyelets.' },
    { key: 'cushion', name: 'Velvet Cushion Covers (Set of 5)', sub: 'Cushions & Rugs', brand: "D'Decor", hsn: '63049260', gst: 5, price: 699, reorder: 10, open: 30, pop: 6, desc: '16 x 16 inch, hidden zip.' },
    { key: 'rug', name: 'Handwoven Cotton Dhurrie Rug (5 x 7 ft)', sub: 'Cushions & Rugs', brand: 'Jaipur Handloom', hsn: '57050042', gst: 5, price: 3499, reorder: 3, open: 10, pop: 2, desc: 'Reversible flat-weave cotton dhurrie.' },
    { key: 'lamp', name: 'Ceramic Table Lamp with Fabric Shade', sub: 'Lamps & Clocks', brand: 'HomeCraft', hsn: '94052090', gst: 18, price: 2299, reorder: 3, open: 10, pop: 3, desc: 'Hand-glazed ceramic base, E27 holder.' },
    { key: 'clock', name: 'Wooden Wall Clock (12 inch)', sub: 'Lamps & Clocks', brand: 'Ajanta', hsn: '91052100', gst: 18, price: 1199, reorder: 4, open: 15, pop: 3, desc: 'Silent sweep movement.' },
    { key: 'candle', name: 'Scented Soy Jar Candle (200 g)', sub: 'Candles', brand: 'Iris', hsn: '34060010', gst: 5, price: 449, reorder: 12, open: 50, pop: 6, batch: true, desc: 'Lavender soy wax, 40 hour burn time.' },
  ],
  suppliers: [
    ['Jodhpur Wood Crafts', 'Mahesh Choudhary', 'Jodhpur', 30],
    ['SleepWell Distributors', 'Arun Prakash', 'Chennai', 21],
    ['Karur Home Textiles', 'P. Selvaraj', 'Karur', 15],
  ],
  wholesale: ['Comfort Interiors', 'Suresh Menon'],
  defect: 'arrived with a damaged corner',
};

const BUILDING: Theme = {
  key: 'building',
  sku: 'BM',
  type: 'GENERAL',
  margin: 0.82,
  categories: {
    Tiles: ['Floor Tiles', 'Wall Tiles'],
    Paints: ['Interior Emulsions', 'Exterior Emulsions', 'Primers'],
    'Cement & Steel': ['Cement', 'TMT Bars'],
    'Plumbing & Sanitary': ['Pipes & Fittings', 'Sanitaryware', 'Faucets'],
    'Adhesives & Tools': ['Adhesives', 'Power Tools'],
  },
  products: [
    { key: 'vtile', name: 'Glazed Vitrified Floor Tile 600 x 600 mm (Box of 4)', sub: 'Floor Tiles', brand: 'Kajaria', unit: 'box', hsn: '69072100', gst: 18, price: 1150, reorder: 40, open: 300, pop: 6, qty: [4, 30, 2], desc: 'Glossy finish, 1.44 sq m per box.', attrs: { Coverage: '1.44 sq m per box' } },
    { key: 'wtile', name: 'Ceramic Wall Tile 300 x 450 mm (Box of 8)', sub: 'Wall Tiles', brand: 'Somany', unit: 'box', hsn: '69072200', gst: 18, price: 720, reorder: 40, open: 250, pop: 5, qty: [4, 24, 2], desc: 'Matt finish for kitchens and bathrooms, 1.08 sq m per box.' },
    { key: 'emul', name: 'Asian Paints Apcolite Premium Emulsion', sub: 'Interior Emulsions', brand: 'Asian Paints', hsn: '32091010', gst: 18, price: 520, reorder: 8, open: 30, pop: 6, desc: 'Washable interior emulsion, smooth finish.', variants: { option: 'Pack', values: [['1 L', 520], ['4 L', 1950], ['10 L', 4700]] } },
    { key: 'apex', name: 'Asian Paints Apex Exterior Emulsion 20 L', sub: 'Exterior Emulsions', brand: 'Asian Paints', hsn: '32091010', gst: 18, price: 6900, reorder: 3, open: 10, pop: 2, desc: 'Weather-proof exterior emulsion.' },
    { key: 'primer', name: 'Berger Water-based Wall Primer 20 L', sub: 'Primers', brand: 'Berger', hsn: '32091090', gst: 18, price: 3200, reorder: 3, open: 12, pop: 2, desc: 'Interior & exterior primer.' },
    { key: 'cement', name: 'UltraTech OPC 53 Grade Cement (50 kg bag)', sub: 'Cement', brand: 'UltraTech', hsn: '25232930', gst: 18, price: 410, reorder: 80, open: 400, pop: 8, batch: true, qty: [5, 60, 5], desc: 'High-strength OPC for RCC work.' },
    { key: 'tmt', name: 'Fe 550D TMT Bar 12 mm', sub: 'TMT Bars', brand: 'JSW Neosteel', unit: 'kg', hsn: '72142090', gst: 18, price: 68, reorder: 500, open: 4000, pop: 5, qty: [50, 400, 10], desc: 'Earthquake-resistant TMT bars, sold by weight.' },
    { key: 'cpvc', name: 'Astral CPVC Pipe 1 inch (3 m)', sub: 'Pipes & Fittings', brand: 'Astral', hsn: '39172390', gst: 18, price: 420, reorder: 20, open: 100, pop: 5, qty: [2, 15, 1], desc: 'SDR 11 hot & cold water pipe.' },
    { key: 'ewc', name: 'Hindware Wall-Hung EWC with Soft-Close Seat', sub: 'Sanitaryware', brand: 'Hindware', hsn: '69101000', gst: 18, price: 6800, reorder: 3, open: 2, pop: 2, scarce: 'low', desc: 'Rimless wall-hung closet.' },
    { key: 'faucet', name: 'Jaquar Single-Lever Basin Mixer', sub: 'Faucets', brand: 'Jaquar', hsn: '84818020', gst: 18, price: 3450, reorder: 3, open: 0, pop: 3, scarce: 'out', desc: 'Chrome-plated brass with ceramic cartridge.' },
    { key: 'adhesive', name: 'Roff Tile Adhesive Type 1 (20 kg bag)', sub: 'Adhesives', brand: 'Roff', hsn: '32141000', gst: 18, price: 550, reorder: 20, open: 120, pop: 5, batch: true, qty: [2, 20, 1], desc: 'Polymer-modified adhesive for floor and wall tiles.' },
    { key: 'drill', name: 'Bosch GSB 500 W Impact Drill', sub: 'Power Tools', brand: 'Bosch', hsn: '84672100', gst: 18, price: 3299, reorder: 2, open: 8, pop: 2, serial: 'BSGSB', desc: '13 mm chuck, variable speed, with 100-piece kit.' },
  ],
  suppliers: [
    ['Sri Murugan Cement Agencies', 'K. Murugan', 'Chennai', 15],
    ['Kajaria Tiles Distributor', 'Vikram Shah', 'Chennai', 30],
    ['Coastal Paints & Hardware', 'Joseph D', 'Chennai', 21],
  ],
  wholesale: ['Sai Constructions', 'Sai Prasad'],
  defect: 'had a crack when we opened the box',
};

const GENERAL: Theme = {
  key: 'general',
  sku: 'GN',
  type: 'GENERAL',
  margin: 0.72,
  categories: {
    Stationery: ['Notebooks', 'Pens & Markers'],
    'Office Supplies': ['Paper', 'Files & Folders', 'Desk Essentials'],
    'Printer Supplies': ['Toner & Ink'],
    'Cleaning & Hygiene': ['Cleaners', 'Hand Care', 'Disposables'],
    Books: ['Fiction'],
  },
  products: [
    { key: 'a4', name: 'JK Copier A4 Paper 75 GSM (Ream of 500)', sub: 'Paper', brand: 'JK Paper', unit: 'pack', hsn: '48025690', gst: 18, price: 299, reorder: 30, open: 150, pop: 8, qty: [1, 10, 1], desc: 'Multipurpose copier paper.' },
    { key: 'note', name: 'Classmate Long Notebook 172 Pages (Pack of 6)', sub: 'Notebooks', brand: 'Classmate', unit: 'pack', hsn: '48202000', gst: 0, price: 330, reorder: 20, open: 80, pop: 6, desc: 'Single-line ruled, 29.7 x 21 cm.' },
    { key: 'pen', name: 'Reynolds Trimax Ball Pen (Pack of 10)', sub: 'Pens & Markers', brand: 'Reynolds', unit: 'pack', hsn: '96081019', gst: 18, price: 100, reorder: 20, open: 80, pop: 6, desc: 'Blue ink, smooth writing.' },
    { key: 'marker', name: 'Camlin Whiteboard Marker', sub: 'Pens & Markers', brand: 'Camlin', hsn: '96082000', gst: 18, price: 30, reorder: 30, open: 40, pop: 5, desc: 'Refillable, low odour.', variants: { option: 'Colour', values: [['Black'], ['Blue'], ['Red'], ['Green']] } },
    { key: 'boxfile', name: 'Solo Box File (Foolscap)', sub: 'Files & Folders', brand: 'Solo', hsn: '48203000', gst: 18, price: 140, reorder: 15, open: 60, pop: 4, desc: 'Board box file with lever clip.' },
    { key: 'stapler', name: 'Kangaro HD-10 Stapler', sub: 'Desk Essentials', brand: 'Kangaro', hsn: '84721000', gst: 18, price: 180, reorder: 8, open: 30, pop: 3, desc: 'Takes No. 10 pins, 20 sheet capacity.' },
    { key: 'calc', name: 'Casio MJ-12D Desktop Calculator', sub: 'Desk Essentials', brand: 'Casio', hsn: '84701000', gst: 18, price: 595, reorder: 4, open: 2, pop: 3, scarce: 'low', desc: '12-digit, tax and GST keys.' },
    { key: 'toner', name: 'HP 88A Black LaserJet Toner Cartridge', sub: 'Toner & Ink', brand: 'HP', hsn: '84439959', gst: 18, price: 2850, reorder: 3, open: 10, pop: 3, serial: 'HP88A', desc: 'Original HP toner, ~1,500 pages.' },
    { key: 'floor', name: 'Lizol Disinfectant Floor Cleaner 975 ml', sub: 'Cleaners', brand: 'Lizol', hsn: '38089400', gst: 18, price: 199, reorder: 20, open: 80, pop: 6, batch: true, desc: 'Kills 99.9% germs, citrus.' },
    { key: 'handwash', name: 'Dettol Liquid Handwash Refill 1.5 L', sub: 'Hand Care', brand: 'Dettol', hsn: '34013011', gst: 18, price: 285, reorder: 12, open: 50, pop: 5, batch: true, desc: 'Original, refill pouch.' },
    { key: 'bags', name: 'Garbage Bags Medium (Pack of 30)', sub: 'Disposables', brand: 'Ezee', unit: 'pack', hsn: '39232100', gst: 18, price: 149, reorder: 20, open: 0, pop: 5, scarce: 'out', desc: '19 x 21 inch, black.' },
    { key: 'novel', name: 'The Guide by R. K. Narayan (Paperback)', sub: 'Fiction', brand: 'Indian Thought Publications', hsn: '49011010', gst: 0, price: 299, reorder: 3, open: 12, pop: 2, desc: 'Sahitya Akademi award-winning novel.' },
  ],
  suppliers: [
    ['Sri Ganesh Stationery Wholesale', 'Ganesh Kumar', 'Chennai', 15],
    ['CleanCare Distributors', 'Farooq Ahmed', 'Chennai', 21],
    ['Office Mart Supplies', 'Rekha Nair', 'Bengaluru', 30],
  ],
  wholesale: ['Apex Business Centre', 'Ravi Shankar'],
  defect: 'was damaged in the box',
};

export const THEMES: Record<ThemeKey, Theme> = { electronics: ELECTRONICS, fashion: FASHION, home: HOME, building: BUILDING, general: GENERAL };

/** The catalogue that fits a Retail sub-industry ("Appliances", "Tiles", "Uniforms"…). */
export function themeFor(subIndustry: string): Theme {
  const s = subIndustry.toLowerCase();
  if (/cloth|tailor|uniform|jewel|diamond|perfume|optical|sport/.test(s)) return FASHION;
  if (/furni|furnish|mattress|carpet|rug|curtain|blind|bath|candle|gift|wall|florist|art/.test(s)) return HOME;
  if (/build|construct|tile|paint|floor|door|wood/.test(s)) return BUILDING;
  if (/applian|electron|theatre|ups|inverter|electrical|light|computer|water|equipment|printing|cartridge/.test(s)) return ELECTRONICS;
  return GENERAL;
}
