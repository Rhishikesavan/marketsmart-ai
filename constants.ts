
import { Category, Product, Market, MarketPrice, PriceTrendPoint } from './types';

export const PRODUCTS: Product[] = [
  // CEREALS & PULSES
  { id: '1', name: 'Rice', category: Category.CEREALS, unit: '100kg Quintal', basePrice: 2800 },
  { id: '1a', name: 'Paddy(Common)', category: Category.CEREALS, unit: '100kg Quintal', basePrice: 2100 },
  { id: '2', name: 'Wheat', category: Category.CEREALS, unit: '100kg Quintal', basePrice: 2400 },
  { id: '11', name: 'Maize', category: Category.CEREALS, unit: '100kg Quintal', basePrice: 2100 },
  { id: '15', name: 'Arhar(Tur/Red Gram)(Whole)', category: Category.PULSES, unit: '100kg Quintal', basePrice: 9500 },

  // VEGETABLES
  { id: '3', name: 'Onion', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 1800 },
  { id: '4', name: 'Potato', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 1200 },
  { id: '5', name: 'Tomato', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 2000 },
  { id: '9', name: 'Garlic', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 12000 },
  { id: '10', name: 'Ginger(Green)', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 6000 },
  { id: '17', name: 'Brinjal', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 1600 },
  { id: '18', name: 'Cauliflower', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 2200 },
  { id: '19', name: 'Carrot', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 2500 },
  { id: '20', name: 'Green Chilli', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 4000 },
  { id: '21', name: 'Green Peas', category: Category.VEGETABLES, unit: '100kg Quintal', basePrice: 3800 },

  // FRUITS
  { id: '6', name: 'Apple', category: Category.FRUITS, unit: '100kg Quintal', basePrice: 8000 },
  { id: '12', name: 'Banana', category: Category.FRUITS, unit: '100kg Quintal', basePrice: 3000 },
  { id: '8', name: 'Mango', category: Category.FRUITS, unit: '100kg Quintal', basePrice: 4500 },
  { id: '22', name: 'Orange', category: Category.FRUITS, unit: '100kg Quintal', basePrice: 4000 },
  { id: '23', name: 'Grapes', category: Category.FRUITS, unit: '100kg Quintal', basePrice: 5500 },
  { id: '24', name: 'Pineapple', category: Category.FRUITS, unit: '100kg Quintal', basePrice: 6000 },
  { id: '25', name: 'Water Melon', category: Category.FRUITS, unit: '100kg Quintal', basePrice: 1500 },

  // OILSEEDS & SPICES
  { id: '12a', name: 'Groundnut', category: Category.OILSEEDS, unit: '100kg Quintal', basePrice: 6500 },
  { id: '14', name: 'Soyabean', category: Category.OILSEEDS, unit: '100kg Quintal', basePrice: 4800 },
  { id: '26', name: 'Turmeric', category: Category.SPICES, unit: '100kg Quintal', basePrice: 8500 },
  { id: '27', name: 'Coriander(Leaves)', category: Category.SPICES, unit: '100kg Quintal', basePrice: 3000 },
];

export const MARKETS: Market[] = [
  // North India
  { id: 'm1', name: 'Azadpur Mandi', location: 'Delhi, NCT', type: 'Wholesale' },
  { id: 'm2', name: 'Khanna Mandi', location: 'Ludhiana, Punjab', type: 'Wholesale' },
  { id: 'm3', name: 'Karnal Grain Market', location: 'Karnal, Haryana', type: 'Direct' },
  { id: 'm4', name: 'Agra Mandi', location: 'Agra, UP', type: 'Wholesale' },
  { id: 'm5', name: 'Kanpur Galla Mandi', location: 'Kanpur, UP', type: 'Wholesale' },
  { id: 'm6', name: 'Amritsar Mandi', location: 'Amritsar, Punjab', type: 'Wholesale' },

  // West India
  { id: 'm7', name: 'Vashi APMC', location: 'Navi Mumbai, Maharashtra', type: 'Wholesale' },
  { id: 'm8', name: 'Lasalgaon Mandi', location: 'Nashik, Maharashtra', type: 'Direct' },
  { id: 'm9', name: 'Ahmedabad APMC', location: 'Ahmedabad, Gujarat', type: 'Wholesale' },
  { id: 'm10', name: 'Rajkot Market Yard', location: 'Rajkot, Gujarat', type: 'Direct' },
  { id: 'm11', name: 'Nagpur Orange Mandi', location: 'Nagpur, Maharashtra', type: 'Wholesale' },
  { id: 'm12', name: 'Jaipur Mohana Mandi', location: 'Jaipur, Rajasthan', type: 'Wholesale' },

  // South India
  { id: 'm13', name: 'Koyambedu Market', location: 'Chennai, Tamil Nadu', type: 'Wholesale' },
  { id: 'm14', name: 'Yeshwanthpur Mandi', location: 'Bangalore, Karnataka', type: 'Wholesale' },
  { id: 'm15', name: 'Erode Turmeric Market', location: 'Erode, Tamil Nadu', type: 'Direct' },
  { id: 'm16', name: 'Guntur Chilli Yard', location: 'Guntur, Andhra Pradesh', type: 'Wholesale' },
  { id: 'm17', name: 'Hubballi APMC', location: 'Hubli, Karnataka', type: 'Direct' },
  { id: 'm18', name: 'Kochi Spices Board', location: 'Ernakulam, Kerala', type: 'Wholesale' },
  { id: 'm19', name: 'Vijayawada Market', location: 'Vijayawada, AP', type: 'Wholesale' },

  // East & Central India
  { id: 'm20', name: 'Mechua Fruit Market', location: 'Kolkata, WB', type: 'Wholesale' },
  { id: 'm21', name: 'Indore Choithram Mandi', location: 'Indore, MP', type: 'Wholesale' },
  { id: 'm22', name: 'Bhopal Karond Mandi', location: 'Bhopal, MP', type: 'Wholesale' },
  { id: 'm23', name: 'Patna Bazaar Samiti', location: 'Patna, Bihar', type: 'Wholesale' },
  { id: 'm24', name: 'Raipur APMC', location: 'Raipur, Chhattisgarh', type: 'Wholesale' },
  { id: 'm25', name: 'Siliguri Regulated Market', location: 'Siliguri, WB', type: 'Direct' },
  { id: 'm26', name: 'Muzaffarpur Litchi Market', location: 'Muzaffarpur, Bihar', type: 'Direct' },
];

export const MOCK_PRICE_DATA = (productId: string): MarketPrice[] => {
  const base = PRODUCTS.find(p => p.id === productId)?.basePrice || 1000;
  return MARKETS.map(m => {
    // Add some regional bias to make it look realistic
    let regionalBias = 1.0;
    if (productId === '2' && m.location.includes('Maharashtra')) regionalBias = 0.9; // Nashik onions cheaper in MH
    if (productId === '8' && m.location.includes('Tamil Nadu')) regionalBias = 0.85; // Turmeric cheaper in Erode
    if (productId === '1' && (m.location.includes('Punjab') || m.location.includes('Haryana'))) regionalBias = 0.92; // Rice cheaper in North

    const variance = (Math.random() - 0.5) * 0.2; // +/- 10%
    const currentPrice = Math.round(base * regionalBias * (1 + variance));
    const change = (Math.random() - 0.5) * 10;

    return {
      marketId: m.id,
      marketName: m.name,
      location: m.location,
      price: currentPrice,
      lastUpdate: Math.floor(Math.random() * 60) + ' mins ago',
      trend: (change > 0 ? 'up' : change < 0 ? 'down' : 'stable') as 'up' | 'down' | 'stable',
      changePercent: parseFloat(change.toFixed(1)),
      isEstimated: true
    };
  });
};

export const MOCK_HISTORY = (productId: string): PriceTrendPoint[] => {
  const base = PRODUCTS.find(p => p.id === productId)?.basePrice || 1000;
  return Array.from({ length: 30 }).map((_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - i));
    const dayVariance = (Math.random() - 0.5) * 0.15;
    const price = Math.round(base * (1 + dayVariance));
    return {
      date: date.toISOString().split('T')[0],
      price: price,
      marketAvg: Math.round(base * 0.9 + (Math.random() * (base * 0.2)))
    };
  });
};
