'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product } from '@prisma/client';
import { useState, useEffect } from 'react';

export interface CartItem {
  product: Product;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  addItem: (product: Product) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  setIsOpen: (isOpen: boolean) => void;
  getTotal: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      addItem: (product) => set((state) => {
        const existing = state.items.find((item) => item.product.id === product.id);
        if (existing) {
          return {
            items: state.items.map((item) =>
              item.product.id === product.id
                ? { ...item, quantity: item.quantity + 1 }
                : item
            ),
          };
        }
        return { items: [...state.items, { product, quantity: 1 }] };
      }),
      removeItem: (productId) => set((state) => ({
        items: state.items.filter((item) => item.product.id !== productId),
      })),
      updateQuantity: (productId, quantity) => set((state) => {
        if (quantity <= 0) {
          return { items: state.items.filter((item) => item.product.id !== productId) };
        }
        return {
          items: state.items.map((item) =>
            item.product.id === productId ? { ...item, quantity } : item
          ),
        };
      }),
      clearCart: () => set({ items: [] }),
      setIsOpen: (isOpen) => set({ isOpen }),
      getTotal: () => {
        return get().items.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
      },
    }),
    {
      name: 'recadito-cart',
      partialize: (state) => ({ items: state.items }), // only persist items, not open/closed state
    }
  )
);

// Custom hook to prevent Next.js hydration mismatch errors when reading from localStorage
export function useCart() {
  const store = useCartStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return {
    items: mounted ? store.items : [],
    isOpen: store.isOpen,
    addItem: store.addItem,
    removeItem: store.removeItem,
    updateQuantity: store.updateQuantity,
    clearCart: store.clearCart,
    setIsOpen: store.setIsOpen,
    getTotal: mounted ? store.getTotal : () => 0,
    itemCount: mounted ? store.items.reduce((acc, item) => acc + item.quantity, 0) : 0,
    isMounted: mounted,
  };
}
