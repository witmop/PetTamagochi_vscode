import type { PetState } from './types';

export const COINS_PER_LEVEL = 10;
export const MAX_COINS = 1_000_000_000;

export const SHOP_ITEMS = [
  { id: 'bow', name: 'Розовый бант', price: 20 },
  { id: 'beanie', name: 'Мятная шапка', price: 40 },
  { id: 'wizard-hat', name: 'Шляпа мага', price: 60 },
] as const;

export type ShopItemId = (typeof SHOP_ITEMS)[number]['id'];

export function shopItemById(id: unknown): (typeof SHOP_ITEMS)[number] | undefined {
  return SHOP_ITEMS.find((item) => item.id === id);
}

export function buyShopItem(
  state: PetState,
  id: unknown,
): PetState | 'unknown-item' | 'already-owned' | 'insufficient-coins' {
  const item = shopItemById(id);
  if (!item) {
    return 'unknown-item';
  }
  if (state.ownedItems.includes(item.id)) {
    return 'already-owned';
  }
  if (state.coins < item.price) {
    return 'insufficient-coins';
  }
  return {
    ...state,
    coins: state.coins - item.price,
    ownedItems: [...state.ownedItems, item.id],
    equippedItem: item.id,
  };
}

export function equipShopItem(state: PetState, id: ShopItemId | null): PetState | undefined {
  if (state.equippedItem === id || (id !== null && !state.ownedItems.includes(id))) {
    return undefined;
  }
  return { ...state, equippedItem: id };
}
