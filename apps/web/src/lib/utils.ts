import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const mergeClasses = extendTailwindMerge({
  extend: {
    theme: {
      font: ['banner'],
      spacing: ['touch'],
      text: ['caption', 'label', 'body', 'subheading', 'heading', 'title', 'display'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return mergeClasses(clsx(inputs));
}
