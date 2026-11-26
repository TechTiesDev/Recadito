import es from './es.json';
import en from './en.json';

export const dictionaries = { es, en };

export type Locale = keyof typeof dictionaries;

// Simple store/hook could be added here later using Zustand
