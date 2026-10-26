import type { ConceptKey, LearnModuleDef } from './types';

/**
 * Every folder in ./modules exports `module` from index.ts and is picked up
 * automatically. Index files are tiny; the interactive part loads on demand.
 */
const found = import.meta.glob<{ module: LearnModuleDef }>('./modules/*/index.ts', { eager: true });

export const LEARN_MODULES: LearnModuleDef[] = Object.values(found)
  .map((m) => m.module)
  .sort((a, b) => a.hazard.localeCompare(b.hazard) || (a.order ?? 50) - (b.order ?? 50));

const byId = new Map(LEARN_MODULES.map((m) => [m.id, m]));
const byConcept = new Map<ConceptKey, LearnModuleDef>();
for (const m of LEARN_MODULES)
  for (const c of m.concepts) if (!byConcept.has(c)) byConcept.set(c, m);

export const learnModule = (id: string) => byId.get(id);
export const moduleForConcept = (concept: ConceptKey) => byConcept.get(concept);
