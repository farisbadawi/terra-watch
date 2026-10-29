import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names; a later Tailwind class overrides a conflicting earlier one (so `className` props win). */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
