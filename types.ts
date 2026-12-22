
export enum Category {
  CEREALS = 'Cereals',
  VEGETABLES = 'Vegetables',
  FRUITS = 'Fruits',
  PULSES = 'Pulses',
  OILSEEDS = 'Oilseeds',
  SPICES = 'Spices',
  OTHERS = 'Others'
}

export enum QualityGrade {
  PREMIUM = 'Premium',
  STANDARD = 'Standard',
  ECONOMY = 'Economy'
}

export enum CalculationUnit {
  KG = 'Kg',
  QUINTAL = 'Quintal'
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  unit: string;
  basePrice: number; // Base price per unit
}

export interface MarketPrice {
  marketId: string;
  marketName: string;
  location: string;
  price: number;
  lastUpdate: string;
  trend: 'up' | 'down' | 'stable';
  changePercent: number;
  isEstimated?: boolean;
}

export interface Market {
  id: string;
  name: string;
  location: string;
  type: 'Wholesale' | 'Retail' | 'Direct';
}

export interface PriceTrendPoint {
  date: string;
  price: number;
  marketAvg: number;
}

export interface AIAnalysisResult {
  fairValueRange: [number, number];
  confidenceScore: number;
  qualityAdjustment: string;
  negotiationStartingPoint: number;
  negotiationTips: string[];
  reasoning: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}
