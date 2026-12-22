
export enum Category {
  CEREALS = 'Cereals',
  VEGETABLES = 'Vegetables',
  FRUITS = 'Fruits',
  PULSES = 'Pulses',
  OILSEEDS = 'Oilseeds',
  SPICES = 'Spices',
  OTHERS = 'Others'
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  unit: string;
}
