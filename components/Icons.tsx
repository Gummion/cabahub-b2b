import {
  Baby,
  Car,
  Dumbbell,
  FlaskConical,
  HeartPulse,
  Home,
  Package,
  Shirt,
  Smartphone,
  Sparkles,
  type LucideProps,
} from 'lucide-react';
import { catKey, type CategoryKey } from '@/lib/catIcons';

const CAT_ICONS: Record<CategoryKey, React.ComponentType<LucideProps>> = {
  health: HeartPulse,
  beauty: Sparkles,
  apparel: Shirt,
  tech: Smartphone,
  auto: Car,
  home: Home,
  chem: FlaskConical,
  kids: Baby,
  sport: Dumbbell,
  package: Package,
};

export function CategoryIcon({ category, className = 'h-4 w-4 shrink-0' }: { category: string; className?: string }) {
  const Icon = CAT_ICONS[catKey(category)];
  return <Icon className={className} strokeWidth={1.85} aria-hidden />;
}
