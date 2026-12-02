import {
  BarChart3,
  Blocks,
  Briefcase,
  Factory,
  HardHat,
  HeartPulse,
  LayoutDashboard,
  Megaphone,
  Settings2,
  ShoppingBag,
  Sprout,
  Users,
  UtensilsCrossed,
  Wallet,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { INDUSTRY_CATEGORIES } from '@/lib/industries';

type Item = { icon: LucideIcon; name: string };

/** Icons for the categories drawn in the diagram; the names come from the industry directory. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Construction: HardHat,
  'Health & Wellness': HeartPulse,
  Manufacturing: Factory,
  Retail: ShoppingBag,
  Agriculture: Sprout,
  'Food & Beverage': UtensilsCrossed,
};
const INDUSTRY_ITEMS: Item[] = INDUSTRY_CATEGORIES.filter((c) => c in CATEGORY_ICONS).map((name) => ({
  name,
  icon: CATEGORY_ICONS[name],
}));
const MORE = INDUSTRY_CATEGORIES.length - INDUSTRY_ITEMS.length;

const ADAPTS: Item[] = [
  { icon: Blocks, name: 'Modules' },
  { icon: Workflow, name: 'Workflows' },
  { icon: LayoutDashboard, name: 'Workspace' },
];

const DEPARTMENTS: Item[] = [
  { icon: BarChart3, name: 'Sales' },
  { icon: Megaphone, name: 'Marketing' },
  { icon: Settings2, name: 'Operations' },
  { icon: Wallet, name: 'Finance' },
  { icon: Users, name: 'Human Resources' },
  { icon: Briefcase, name: 'Management' },
];

function Chip({ icon: Icon, name, className = '' }: Item & { className?: string }) {
  return (
    <div className={`flex min-h-14 items-center gap-2 rounded-xl bg-slate-100 px-2.5 py-2 sm:gap-3 sm:px-4 ${className}`}>
      <Icon className="h-5 w-5 shrink-0 text-teal-700" aria-hidden />
      <span className="min-w-0 text-xs font-medium leading-tight min-[360px]:text-sm sm:text-base">{name}</span>
    </div>
  );
}

function Hub({ className = '' }: { className?: string }) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl bg-teal-700 px-6 py-6 text-center text-white ${className}`}
    >
      <span className="text-xl font-semibold leading-tight">Drawlead</span>
      <span className="text-xl font-light leading-tight">360 OS</span>
    </div>
  );
}

/** Connector lines stretched to fill their box. */
function Lines({ d, className }: { d: string; className: string }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className={`text-teal-600 ${className}`}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** `rows` evenly spaced curves meeting mid-right, or spreading out from mid-left when `out`. */
function fan(rows: number, out = false) {
  return Array.from({ length: rows }, (_, i) => {
    const y = ((i + 0.5) / rows) * 100;
    return out ? `M0 50 C50 50 50 ${y} 100 ${y}` : `M0 ${y} C50 ${y} 50 50 100 50`;
  }).join(' ');
}

/** Section 02: many industries feed one OS, which adapts what each business gets. */
export function IndustriesDiagram() {
  return (
    <figure
      aria-label="Different industries connect to Drawlead 360 OS, which adapts modules, workflows and workspace to each business."
      className="mx-auto flex max-w-xl flex-col md:max-w-none md:flex-row md:items-stretch"
    >
      <div className="grid grid-cols-2 gap-3 md:w-60 md:grid-cols-1 lg:w-72">
        {INDUSTRY_ITEMS.map((n) => (
          <Chip key={n.name} {...n} />
        ))}
        <p className="col-span-2 flex min-h-14 items-center justify-center rounded-xl bg-slate-100 px-4 text-sm font-medium text-slate-600 sm:text-base md:col-span-1">
          + {MORE} more categories
        </p>
      </div>
      {/* -my-1.5: half a row gap, so each curve ends at the middle of its row */}
      <Lines d={fan(INDUSTRY_ITEMS.length + 1)} className="-my-1.5 hidden h-auto w-0 min-w-0 flex-1 md:block" />
      <div className="mx-auto h-8 w-0.5 bg-teal-600 md:hidden" />
      <Hub className="md:w-44 md:self-center md:py-12 lg:w-60" />
      <div className="mx-auto h-8 w-0.5 bg-teal-600 md:hidden" />
      <Lines d={fan(ADAPTS.length, true)} className="-my-1.5 hidden h-auto w-0 min-w-0 flex-1 md:block" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:w-44 md:grid-cols-1 lg:w-60">
        {ADAPTS.map((n) => (
          <Chip key={n.name} {...n} className="md:my-auto" />
        ))}
      </div>
    </figure>
  );
}

/** Section 04: six departments around one hub. */
export function DepartmentsDiagram() {
  return (
    <figure aria-label="Sales, Marketing, Operations, Finance, Human Resources and Management connected to Drawlead 360 OS.">
      {/* Phones: hub on top, a trunk line with a branch to each department */}
      <div className="mx-auto max-w-md sm:hidden">
        <Hub />
        <div className="relative grid grid-cols-2 gap-x-6 gap-y-4 pt-6">
          <span aria-hidden className="absolute bottom-7 left-1/2 top-0 w-0.5 -translate-x-1/2 bg-teal-600" />
          {DEPARTMENTS.map((n, i) => (
            <div key={n.name} className="relative flex">
              <span
                aria-hidden
                className={`absolute top-1/2 h-0.5 w-3 bg-teal-600 ${i % 2 ? '-left-3' : '-right-3'}`}
              />
              <Chip {...n} className="w-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Tablet and up: three departments above and three below the hub */}
      <div className="relative hidden sm:block">
        {/* Half a column gap wider on each side, so the lines meet the column centres */}
        <Lines
          d="M16.67 14 V86 M50 14 V86 M83.33 14 V86 M16.67 50 H83.33"
          className="absolute -left-3 top-0 h-full w-[calc(100%+1.5rem)]"
        />
        <div className="relative grid grid-cols-3 gap-x-6 gap-y-16">
          {DEPARTMENTS.slice(0, 3).map((n) => (
            <DepartmentNode key={n.name} {...n} />
          ))}
          <Hub className="col-span-3 mx-auto w-52 py-9" />
          {DEPARTMENTS.slice(3).map((n) => (
            <DepartmentNode key={n.name} {...n} />
          ))}
        </div>
      </div>
    </figure>
  );
}

function DepartmentNode({ icon: Icon, name }: Item) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl bg-slate-100 px-2 py-5 text-center">
      <Icon className="h-7 w-7 text-teal-700" aria-hidden />
      <span className="text-sm font-medium leading-tight xl:text-base">{name}</span>
    </div>
  );
}
