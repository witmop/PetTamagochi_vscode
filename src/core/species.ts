import type { PetSpecies } from './types';

export const DEFAULT_SPECIES: PetSpecies = 'mochi';

const SPECIES_IDS: PetSpecies[] = ['mochi', 'penguin'];

export interface PetSpeciesInfo {
  id: PetSpecies;
  /** Character name shown in the picker, not the user-given pet name. */
  name: string;
  tagline: string;
  description: string;
  sprite: string;
}

export const PET_SPECIES: PetSpeciesInfo[] = [
  {
    id: 'mochi',
    name: 'Моти',
    tagline: 'Мятный питомец',
    description: 'Уютный мятный питомец с мягкими ушками и тёплым взглядом.',
    sprite: 'pet-sprite.svg',
  },
  {
    id: 'penguin',
    name: 'Пингвинчик',
    tagline: 'Полярный пингвин',
    description: 'Маленький пингвин в тёмно-синем фраке, любит лёд и успешные сборки.',
    sprite: 'penguin-sprite.svg',
  },
];

export function isPetSpecies(value: unknown): value is PetSpecies {
  return typeof value === 'string' && (SPECIES_IDS as string[]).includes(value);
}

export function speciesInfo(id: PetSpecies): PetSpeciesInfo {
  return PET_SPECIES.find((entry) => entry.id === id) ?? PET_SPECIES[0];
}
