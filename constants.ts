import { Category, Product } from './types';

export const PRODUCTS: Product[] = [
  // CEREALS & PULSES
  { id: '1', name: 'Rice', category: Category.CEREALS, unit: 'Quintal' },
  { id: '1a', name: 'Paddy(Common)', category: Category.CEREALS, unit: 'Quintal' },
  { id: '2', name: 'Wheat', category: Category.CEREALS, unit: 'Quintal' },
  { id: '11', name: 'Maize', category: Category.CEREALS, unit: 'Quintal' },
  { id: '15', name: 'Arhar(Tur/Red Gram)(Whole)', category: Category.PULSES, unit: 'Quintal' },

  // VEGETABLES
  { id: '3', name: 'Onion', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '4', name: 'Potato', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '5', name: 'Tomato', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '9', name: 'Garlic', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '10', name: 'Ginger(Green)', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '17', name: 'Brinjal', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '18', name: 'Cauliflower', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '19', name: 'Carrot', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '20', name: 'Green Chilli', category: Category.VEGETABLES, unit: 'Quintal' },
  { id: '21', name: 'Green Peas', category: Category.VEGETABLES, unit: 'Quintal' },

  // FRUITS
  { id: '6', name: 'Apple', category: Category.FRUITS, unit: 'Quintal' },
  { id: '12', name: 'Banana', category: Category.FRUITS, unit: 'Quintal' },
  { id: '8', name: 'Mango', category: Category.FRUITS, unit: 'Quintal' },
  { id: '22', name: 'Orange', category: Category.FRUITS, unit: 'Quintal' },
  { id: '23', name: 'Grapes', category: Category.FRUITS, unit: 'Quintal' },
  { id: '24', name: 'Pineapple', category: Category.FRUITS, unit: 'Quintal' },
  { id: '25', name: 'Water Melon', category: Category.FRUITS, unit: 'Quintal' },

  // OILSEEDS & SPICES
  { id: '12a', name: 'Groundnut', category: Category.OILSEEDS, unit: 'Quintal' },
  { id: '14', name: 'Soyabean', category: Category.OILSEEDS, unit: 'Quintal' },
  { id: '26', name: 'Turmeric', category: Category.SPICES, unit: 'Quintal' },
  { id: '27', name: 'Coriander(Leaves)', category: Category.SPICES, unit: 'Quintal' },
];
