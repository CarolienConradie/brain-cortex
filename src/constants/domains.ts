import { CognitiveDomain } from '../types';

/** Presentation metadata for each cognitive domain (labels, icons, colors). */
export const DOMAIN_META: Record<
  CognitiveDomain,
  { label: string; icon: string; color: string; blurb: string }
> = {
  speed:     { label: 'Speed',     icon: '⚡', color: '#0A84FF', blurb: 'Mental processing speed' },
  memory:    { label: 'Memory',    icon: '🧠', color: '#FF6B6B', blurb: 'Working memory & recall' },
  attention: { label: 'Attention', icon: '🎯', color: '#4ECDC4', blurb: 'Focus & sustained attention' },
  reasoning: { label: 'Reasoning', icon: '🧩', color: '#7C3AED', blurb: 'Logic & problem solving' },
  language:  { label: 'Language',  icon: '🔤', color: '#34C759', blurb: 'Verbal fluency' },
};

/** Stable display order for domains. */
export const DOMAIN_ORDER: CognitiveDomain[] = [
  'speed',
  'memory',
  'attention',
  'reasoning',
  'language',
];
