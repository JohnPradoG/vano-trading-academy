export interface Candle { t: number; o: number; h: number; l: number; c: number; v?: number } // t: segundos UTC
export type TF = 1 | 5 | 15 | 60
export type Dir = 'long' | 'short'
export type Trend = 'up' | 'down'
