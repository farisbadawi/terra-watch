import type { HazardType } from '@terra/shared';
import type { ComponentType } from 'react';

/**
 * A concept the app can explain interactively. Anywhere a value of this kind
 * appears (an EF rating, a hurricane category, a magnitude), a ConceptChip can
 * open the module that explains it, already focused on that value.
 */
export type ConceptKey =
  | 'ef'
  | 'supercell'
  | 'cig'
  | 'spc-risk'
  | 'spc-probability'
  | 'watch-warning'
  | 'damage-threat'
  | 'hail-size'
  | 'saffir-simpson'
  | 'storm-surge'
  | 'magnitude'
  | 'mmi'
  | 'depth'
  | 'plate-boundaries'
  | 'tsunami'
  | 'vei'
  | 'wildfire-spread'
  | 'frp'
  | 'flood-depth'
  | 'radar-reflectivity'
  | 'radar-velocity'
  | 'hook-echo'
  | 'debris-signature';

export interface LearnModuleProps {
  /** Value to open on, in the concept's own notation: 'EF3', '4', '6.5', 'ENH', 'warning'. */
  focus?: string;
}

export interface QuizQuestion {
  prompt: string;
  options: string[];
  /** Index into options. */
  answer: number;
  /** Shown after answering, right or wrong. */
  explanation: string;
}

export interface Source {
  label: string;
  url: string;
}

export interface LearnModuleDef {
  id: string;
  hazard: HazardType | 'general';
  title: string;
  /** One line for the Learn hub card. */
  hook: string;
  concepts: ConceptKey[];
  minutes: number;
  load: () => Promise<{ default: ComponentType<LearnModuleProps> }>;
  quiz?: QuizQuestion[];
  sources: Source[];
  /** Lower sorts first within a hazard. */
  order?: number;
}
