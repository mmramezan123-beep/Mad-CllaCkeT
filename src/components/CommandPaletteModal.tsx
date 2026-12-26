import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpLeft,
  Bot,
  Clapperboard,
  Command,
  FileText,
  Film,
  ListChecks,
  MapPin,
  Mic,
  Package,
  Palette,
  Printer,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  CrewMember,
  DailiesReview,
  DEPARTMENT_LABELS,
  DepartmentPackage,
  EQUIPMENT_STATUS_LABELS,
  EquipmentItem,
  ExtraPerson,
  LookbookAsset,
  ProductionLocation,
  ProductionTask,
  ProjectDocument,
  RoleLevel,
  ScheduleScene,
} from '../types/clacket';
import { toPersianDigits } from '../utils/jalali';

export type PaletteQuickAction =
  | 'print_callsheet'
  | 'print_shotlist'
  | 'print_equipment'
  | 'print_budget'
  | 'print_tasks'
  | 'print_breakdown'
  | 'open_customizer'
  | 'open_voice_waste'
  | 'open_copilot';

export interface PaletteNavOption {
  id: string;
  label: string;
  groupLabel: string;
  allowedRoles: RoleLevel[];
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  effectiveRole: RoleLevel;
  navItems: PaletteNavOption[];
  scenes: ScheduleScene[];
  crew: CrewMember[];
  tasks: ProductionTask[];
  locations: ProductionLocation[];
  equipmentItems: EquipmentItem[];
  documents: ProjectDocument[];
  dailiesReviews: DailiesReview[];
  extras?: ExtraPerson[];
  lookbookAssets?: LookbookAsset[];
  deptPackages?: DepartmentPackage[];
  onNavigate: (tab: string) => void;
  onTriggerAction: (action: PaletteQuickAction) => void;
}

interface SearchResultItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  effectiveRole,
  navItems,
  scenes,
  crew,
  tasks,
  locations,
  equipmentItems,
  documents,
  dailiesReviews,
  extras = [],
  lookbookAssets = [],
  deptPackages = [],
  onNavigate,
  onTriggerAction,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];
    const canSeeL3 = effectiveRole !== 'L4';
    const canSeeCrew = effectiveRole === 'L1' || effectiveRole === 'L2';

    const permittedNav = navItems.filter((n) => n.allowedRoles.includes(effectiveRole));
    for (const nav of permittedNav) {
      items.push({
        id: `nav:${nav.id}`,
        category: 'ناوبری سریع',
        title: nav.label,
        subtitle: nav.groupLabel,
        icon: <ArrowUpLeft className="w-4 h-4 text-accent-text" />,
        onSelect: () => {
          onNavigate(nav.id);
          onClose();
        },
      });
    }

    items.push({
      id: 'act:print_callsheet',
      category: 'عملیات فوری',
      title: 'چاپ آفیش روزانه',
      subtitle: 'خروجی چاپی استاندارد با نشانی لوکیشن، ساعت حضور و بیمارستان',
      icon: <Printer className="w-4 h-4 text-amber-400" />,
      onSelect: () => {
        onTriggerAction('print_callsheet');
        onClose();
      },
    });
    items.push({
      id: 'act:print_shotlist',
      category: 'عملیات فوری',
      title: 'چاپ شات‌لیست و دکوپاژ',
      subtitle: 'جدول چاپی پلان‌ها، لنزها و زاویه دوربین',
      icon: <Printer className="w-4 h-4 text-emerald-400" />,
      onSelect: () => {
        onTriggerAction('print_shotlist');
        onClose();
      },
    });
    if (canSeeL3) {
      items.push({
        id: 'act:print_equipment',
        category: 'عملیات فوری',
        title: 'چاپ فهرست تجهیزات و اجاره',
        subtitle: 'برگه تحویل و کنترل فنی دوربین، نور و صدا',
        icon: <Package className="w-4 h-4 text-sky-400" />,
        onSelect: () => {
          onTriggerAction('print_equipment');
          onClose();
        },
      });
      items.push({
        id: 'act:print_breakdown',
        category: 'عملیات فوری',
        title: 'چاپ برگه تفکیک فیلم‌نامه',
        subtitle: 'فهرست کامل عناصر صحنه به تفکیک سکانس و دپارتمان',
        icon: <Printer className="w-4 h-4 text-violet-400" />,
        onSelect: () => {
          onTriggerAction('print_breakdown');
          onClose();
        },
      });
    }
    items.push({
      id: 'act:print_tasks',
      category: 'عملیات فوری',
      title: 'چاپ فهرست پیگیری وظایف',
      subtitle: 'خروجی چاپی کارهای قابل مشاهده، مسئولین و درصد پیشرفت',
      icon: <Printer className="w-4 h-4 text-teal-400" />,
      onSelect: () => {
        onTriggerAction('print_tasks');
        onClose();
      },
    });
    if (effectiveRole === 'L1') {
      items.push({
        id: 'act:print_budget',
        category: 'عملیات فوری',
        title: 'چاپ خلاصه بودجه و هزینه‌های روز',
        subtitle: 'نسخه چاپی رسمی برآورد، هزینه واقعی و انحراف به تومان',
        icon: <Printer className="w-4 h-4 text-rose-400" />,
        onSelect: () => {
          onTriggerAction('print_budget');
          onClose();
        },
      });
    }
    items.push({
      id: 'act:customizer',
      category: 'عملیات فوری',
      title: 'باز کردن پنل شخصی‌سازی استودیو',
      subtitle: 'تغییر تم، رنگ تاکید، چگالی و چیدمان نقش',
      icon: <SlidersHorizontal className="w-4 h-4 text-indigo-400" />,
      onSelect: () => {
        onTriggerAction('open_customizer');
        onClose();
      },
    });
    items.push({
      id: 'act:voice_waste',
      category: 'عملیات فوری',
      title: 'ثبت گزارش صوتی سر صحنه',
      subtitle: 'ضبط سریع یادداشت صوتی یا متنی با پشتیبانی آفلاین',
      icon: <Mic className="w-4 h-4 text-rose-400" />,
      onSelect: () => {
        onTriggerAction('open_voice_waste');
        onClose();
      },
    });
    items.push({
      id: 'act:copilot',
      category: 'عملیات فوری',
      title: 'دستیار هوشمند کارگردان',
      subtitle: 'پاسخ‌گویی زنده بر اساس داده‌های سکانس، برداشت و صحنه',
      icon: <Bot className="w-4 h-4 text-amber-400" />,
      onSelect: () => {
        onTriggerAction('open_copilot');
        onClose();
      },
    });

    for (const s of scenes) {
      items.push({
        id: `scene:${s.sceneId}`,
        category: 'سکانس‌ها',
        title: `سکانس ${toPersianDigits(s.sceneNumber)} — ${s.title}`,
        subtitle: `${s.location} · روز ${toPersianDigits(s.shootDay)} · ${s.intExt}/${s.dayNight}`,
        icon: <Clapperboard className="w-4 h-4 text-amber-400" />,
        onSelect: () => {
          onNavigate('schedule');
          onClose();
        },
      });
    }

    for (const loc of locations) {
      items.push({
        id: `loc:${loc.locationId}`,
        category: 'لوکیشن‌ها',
        title: loc.name,
        subtitle: `${loc.address} · هماهنگی: ${loc.contactName}`,
        icon: <MapPin className="w-4 h-4 text-emerald-400" />,
        onSelect: () => {
          onNavigate('locations');
          onClose();
        },
      });
    }

    if (canSeeL3) {
      for (const eq of equipmentItems) {
        items.push({
          id: `eq:${eq.equipmentId}`,
          category: 'تجهیزات و کرایه',
          title: eq.name,
          subtitle: `${eq.vendorName} · ${EQUIPMENT_STATUS_LABELS[eq.status]}`,
          icon: <Package className="w-4 h-4 text-sky-400" />,
          onSelect: () => {
            onNavigate('equipment');
            onClose();
          },
        });
      }
    }

    if (canSeeCrew) {
      for (const member of crew) {
        items.push({
          id: `crew:${member.memberId}`,
          category: 'عوامل پروژه',
          title: member.name,
          subtitle: `${member.jobTitle} · ${DEPARTMENT_LABELS[member.department]}`,
          icon: <Users className="w-4 h-4 text-violet-400" />,
          onSelect: () => {
            onNavigate('crew');
            onClose();
          },
        });
      }
    }

    if (canSeeL3) {
      for (const t of tasks) {
        items.push({
          id: `task:${t.taskId}`,
          category: 'وظایف',
          title: t.title,
          subtitle: `${DEPARTMENT_LABELS[t.department]} · ${t.assigneeName}`,
          icon: <ListChecks className="w-4 h-4 text-rose-400" />,
          onSelect: () => {
            onNavigate('tasks');
            onClose();
          },
        });
      }

      for (const docItem of documents) {
        items.push({
          id: `doc:${docItem.docId}`,
          category: 'اسناد و فیلم‌نامه',
          title: docItem.title,
          subtitle: `نسخه ${docItem.version} · ${docItem.uploadedByName}`,
          icon: <FileText className="w-4 h-4 text-cyan-400" />,
          onSelect: () => {
            onNavigate('documents');
            onClose();
          },
        });
      }

      for (const d of dailiesReviews) {
        items.push({
          id: `daily:${d.reviewId}`,
          category: 'راش و بازبینی',
          title: `${d.title} (${d.version})`,
          subtitle: `سکانس ${toPersianDigits(d.sceneNumber)} · ${toPersianDigits(d.comments.length)} یادداشت`,
          icon: <Film className="w-4 h-4 text-fuchsia-400" />,
          onSelect: () => {
            onNavigate('dailies');
            onClose();
          },
        });
      }
    }

    for (const lb of lookbookAssets) {
      items.push({
        id: `lookbook:${lb.assetId}`,
        category: 'لوک‌بوک بصری',
        title: lb.title,
        subtitle: `سکانس‌های ${lb.sceneNumbers.join('، ')} · دمای نور ${toPersianDigits(lb.lightingTempK)}K`,
        icon: <Palette className="w-4 h-4 text-pink-400" />,
        onSelect: () => {
          onNavigate('lookbook');
          onClose();
        },
      });
    }

    if (canSeeL3) {
      for (const ex of extras) {
        items.push({
          id: `extra:${ex.extraId}`,
          category: 'هنروران صحنه',
          title: ex.fullName,
          subtitle: `روز ${toPersianDigits(ex.shootDay)} · آفیش ${ex.callTime} · ${ex.wardrobeNote}`,
          icon: <Users className="w-4 h-4 text-emerald-400" />,
          onSelect: () => {
            onNavigate('extras');
            onClose();
          },
        });
      }

      for (const pkg of deptPackages) {
        items.push({
          id: `pkg:${pkg.packageId}`,
          category: 'پکیج دپارتمان‌ها',
          title: pkg.title,
          subtitle: `${pkg.vendorName} · ${DEPARTMENT_LABELS[pkg.department]}`,
          icon: <Package className="w-4 h-4 text-sky-400" />,
          onSelect: () => {
            onNavigate('locations');
            onClose();
          },
        });
      }
    }

    return items;
  }, [
    navItems,
    effectiveRole,
    scenes,
    locations,
    equipmentItems,
    crew,
    tasks,
    documents,
    dailiesReviews,
    extras,
    lookbookAssets,
    deptPackages,
    onNavigate,
    onTriggerAction,
    onClose,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.slice(0, 14);
    }
    return allItems
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle} ${item.category}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 24);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="w-full max-w-2xl studio-surface border border-line rounded-2xl shadow-[var(--cl-shadow-overlay)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line bg-surface-inset">
          <Search className="w-5 h-5 text-accent-text shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجوی سراسری در سکانس، لوکیشن، تجهیزات، عوامل، وظایف، اسناد و ناوبری..."
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover transition cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-ink-muted">
              نتیجه‌ای برای «{query}» پیدا نشد.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition cursor-pointer ${
                    isSelected
                      ? 'bg-accent-soft border border-accent-border text-ink'
                      : 'border border-transparent hover:bg-surface-hover text-ink'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-surface-inset border border-line flex items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{item.title}</div>
                      <div className="text-[11px] text-ink-muted truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-surface-elevated border border-line text-ink-secondary shrink-0">
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-line bg-surface-inset flex items-center justify-between text-[11px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Command className="w-3 h-3" /> K برای باز/بسته کردن
            </span>
            <span>↑↓ انتخاب · Enter اجرا · Esc بستن</span>
          </div>
          <span>{toPersianDigits(filtered.length)} نتیجه</span>
        </div>
      </div>
    </div>
  );
};
