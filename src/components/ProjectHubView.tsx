import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  Clapperboard,
  Film,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  ClacketProject,
  ProjectLifecycleStatus,
  RoleLevel,
} from '../types/clacket';
import { parseProjectMutationError } from '../domain/projectPayload';
import {
  formatPendingTooltip,
  ProjectPendingCounts,
} from '../domain/projectHubBadges';
import { fetchProjectPendingSummaries } from '../services/firestoreService';
import { toPersianDigits } from '../utils/jalali';
import { ThemeMode, useWorkspace } from '../context/WorkspaceContext';
import {
  cardTapMotion,
  dashboardCardVariants,
  dashboardStaggerContainer,
  STUDIO_SPRING_HOVER,
} from '../utils/motionPresets';
import {
  PROJECT_STATUS_LABELS,
  ProjectFormModal,
  ProjectPatchInput,
  ProjectPayloadInput,
} from './ProjectFormModal';

import heroSoundstage from '../assets/images/cinema_soundstage_hero_1795221178384.jpg';
import setArchitect from '../assets/images/set_architect_studio_1795224500444.jpg';
import setBasement from '../assets/images/set_basement_corridor_1795224501099.jpg';
import setCourtyard from '../assets/images/set_courtyard_rain_1795224501393.jpg';
import setMetro from '../assets/images/set_metro_dawn_1795224501802.jpg';

const PROJECT_STILLS = [heroSoundstage, setCourtyard, setMetro, setArchitect, setBasement];

const THEME_CYCLE: { id: ThemeMode; label: string }[] = [
  { id: 'cinema_dark', label: 'تاریک استودیویی' },
  { id: 'oled_night', label: 'شب‌صحنه OLED' },
  { id: 'daylight', label: 'روشن روزصحنه' },
];

type PhaseFilter = 'all' | ProjectLifecycleStatus;

const PHASE_FILTERS: Array<{ id: PhaseFilter; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'pre_production', label: 'پیش‌تولید' },
  { id: 'shooting', label: 'فیلم‌برداری' },
  { id: 'post_production', label: 'پس‌تولید' },
  { id: 'wrapped', label: 'پایان' },
];

function getProjectCoverImage(projectId: string): string {
  if (projectId === 'clacket_main') return heroSoundstage;
  let hash = 0;
  for (let i = 0; i < projectId.length; i += 1) {
    hash = (hash * 31 + projectId.charCodeAt(i)) % PROJECT_STILLS.length;
  }
  return PROJECT_STILLS[Math.abs(hash) % PROJECT_STILLS.length];
}

interface ProjectHubViewProps {
  userUid: string;
  userRole: RoleLevel;
  projects: ClacketProject[];
  projectsLoaded: boolean;
  onEnterProject: (projectId: string) => void;
  onCreateProject: (payload: ProjectPayloadInput, withStarterTemplate: boolean) => Promise<void>;
  onUpdateProject: (projectId: string, patch: ProjectPatchInput) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onSignOut: () => void;
}

export const ProjectHubView: React.FC<ProjectHubViewProps> = ({
  userUid,
  userRole,
  projects,
  projectsLoaded,
  onEnterProject,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onSignOut,
}) => {
  const { prefs, isDark, setThemeMode } = useWorkspace();
  const [searchQuery, setSearchQuery] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ClacketProject | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<{ title: string; detail: string } | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [pendingMap, setPendingMap] = useState<Record<string, ProjectPendingCounts>>({});

  const canCreate = userRole === 'L1';

  const projectIdsKey = useMemo(
    () => projects.map((p) => p.projectId).join(','),
    [projects]
  );

  useEffect(() => {
    let active = true;
    if (!projectsLoaded || !userUid || !projectIdsKey) {
      setPendingMap({});
      return;
    }
    const ids = projectIdsKey.split(',').filter(Boolean);
    fetchProjectPendingSummaries(userUid, userRole, ids).then((map) => {
      if (active) setPendingMap(map);
    });
    return () => {
      active = false;
    };
  }, [projectsLoaded, userUid, userRole, projectIdsKey]);

  const cycleTheme = () => {
    const idx = THEME_CYCLE.findIndex((t) => t.id === prefs.themeMode);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    setThemeMode(next.id);
  };

  const currentThemeLabel =
    THEME_CYCLE.find((t) => t.id === prefs.themeMode)?.label ?? 'تاریک استودیویی';

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((proj) => {
      if (phaseFilter !== 'all' && proj.status !== phaseFilter) return false;
      if (!q) return true;
      return (
        proj.title.toLowerCase().includes(q) ||
        (proj.directorName ?? '').toLowerCase().includes(q)
      );
    });
  }, [projects, phaseFilter, searchQuery]);

  const handleConfirmDelete = async (projectId: string) => {
    setDeleteError(null);
    try {
      await onDeleteProject(projectId);
      setConfirmDeleteId(null);
    } catch (err) {
      setConfirmDeleteId(null);
      setDeleteError(parseProjectMutationError(err));
    }
  };

  const hasFilters = phaseFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div dir="rtl" className="min-h-screen studio-ambient-canvas text-ink flex flex-col">
      {/* Ultra-minimal 3-zone top bar */}
      <header className="h-16 px-4 lg:px-8 border-b border-line studio-glass sticky top-0 z-30 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-accent text-accent-ink flex items-center justify-center shrink-0">
            <Clapperboard className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-ink font-display whitespace-nowrap">
            کلاکت
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={cycleTheme}
            title={`تغییر تم (${currentThemeLabel})`}
            aria-label={`تغییر تم: ${currentThemeLabel}`}
            className="h-9 w-9 rounded-xl border border-line bg-surface-elevated hover:bg-surface-hover text-ink-secondary hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {isDark ? <Moon className="w-4 h-4 text-accent-text" /> : <Sun className="w-4 h-4 text-accent-text" />}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            title="خروج"
            aria-label="خروج"
            className="h-9 w-9 rounded-xl border border-line bg-surface-elevated hover:bg-surface-hover text-ink-secondary hover:text-rose-500 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="h-9 px-4 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>پروژه جدید</span>
            </button>
          )}
        </div>
      </header>

      {/* Clean Minimal Canvas */}
      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 space-y-6">
        {/* Heading & Quiet Inline Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-ink font-display whitespace-nowrap">
            پروژه‌ها
            {projectsLoaded && (
              <span className="mr-2 text-sm font-normal text-ink-muted tabular-nums">
                {toPersianDigits(projects.length)}
              </span>
            )}
          </h1>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جست‌وجو..."
                className="w-full h-9 pr-8 pl-3 rounded-xl border border-line bg-surface text-xs text-ink placeholder:text-ink-muted focus:border-accent-border focus:outline-none transition-colors"
              />
            </div>

            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-surface-inset border border-line overflow-x-auto">
              {PHASE_FILTERS.map((tab) => {
                const active = phaseFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPhaseFilter(tab.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-surface text-ink font-semibold shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Delete Error Feedback */}
        {deleteError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-500"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="font-bold">{deleteError.title}: </span>
              <span>{deleteError.detail}</span>
            </div>
            <button
              type="button"
              onClick={() => setDeleteError(null)}
              className="text-[11px] underline shrink-0 cursor-pointer"
            >
              بستن
            </button>
          </div>
        )}

        {/* Loading / Empty / Minimal Cards */}
        {!projectsLoaded ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-line bg-surface overflow-hidden animate-pulse"
              >
                <div className="aspect-[16/9] bg-surface-elevated" />
                <div className="p-4 space-y-2.5">
                  <div className="h-4 w-40 rounded bg-surface-elevated" />
                  <div className="h-3 w-28 rounded bg-surface-elevated" />
                </div>
              </div>
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-12 text-center space-y-4">
            <Film className="w-8 h-8 text-ink-muted mx-auto" />
            <p className="text-sm font-semibold text-ink">هنوز پروژه‌ای ثبت نشده است</p>
            {canCreate && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="h-10 px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>ایجاد اولین پروژه</span>
              </button>
            )}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-10 text-center space-y-3">
            <p className="text-xs text-ink-secondary">پروژه‌ای مطابق جست‌وجو یا فیلتر پیدا نشد.</p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPhaseFilter('all');
                }}
                className="h-8 px-3.5 rounded-lg border border-line hover:bg-surface-hover text-xs text-ink transition-colors cursor-pointer"
              >
                پاک‌کردن فیلتر
              </button>
            )}
          </div>
        ) : (
          <motion.section
            variants={dashboardStaggerContainer}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {filteredProjects.map((proj) => {
              const coverSrc = getProjectCoverImage(proj.projectId);
              const imgBroken = Boolean(brokenImages[proj.projectId]);
              const pending = pendingMap[proj.projectId];
              const hasPending = Boolean(pending && pending.total > 0);
              const pendingTooltip = pending
                ? formatPendingTooltip(pending, toPersianDigits)
                : '';
              const canDelete =
                canCreate && proj.projectId !== 'clacket_main' && projects.length > 1;

              return (
                <motion.article
                  key={proj.projectId}
                  variants={dashboardCardVariants}
                  whileHover={{ y: -3, transition: STUDIO_SPRING_HOVER }}
                  whileTap={cardTapMotion}
                  className="group relative rounded-2xl border border-line hover:border-line-strong bg-surface overflow-hidden transition-colors flex flex-col"
                >
                  {/* Unhandled message / task notification mark */}
                  {hasPending && pending && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEnterProject(proj.projectId);
                      }}
                      title={pendingTooltip}
                      aria-label={pendingTooltip}
                      className="absolute top-3 left-3 z-20 h-7 px-2 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 shadow-md cursor-pointer hover:bg-amber-400 transition-colors tabular-nums"
                    >
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      <span>{toPersianDigits(pending.total)}</span>
                    </button>
                  )}

                  {/* Subtle L1 Edit/Delete on Hover */}
                  {canCreate && (
                    <div className="absolute top-3 right-3 z-20 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingProject(proj);
                        }}
                        title="ویرایش"
                        aria-label={`ویرایش ${proj.title}`}
                        className="h-7 w-7 rounded-lg bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {canDelete &&
                        (confirmDeleteId === proj.projectId ? (
                          <div className="flex items-center gap-1 rounded-lg bg-black/75 backdrop-blur-sm px-1.5 h-7">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleConfirmDelete(proj.projectId);
                              }}
                              className="text-[10px] font-bold text-rose-400 hover:text-rose-300 cursor-pointer whitespace-nowrap"
                            >
                              حذف؟
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                              }}
                              className="text-[10px] text-white/75 hover:text-white cursor-pointer"
                            >
                              لغو
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(proj.projectId);
                            }}
                            title="حذف"
                            aria-label={`حذف ${proj.title}`}
                            className="h-7 w-7 rounded-lg bg-black/60 hover:bg-rose-600/85 text-white backdrop-blur-sm inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  )}

                  {/* Clickable Card Body: Image + Only Film Name, Director, Status */}
                  <button
                    type="button"
                    onClick={() => onEnterProject(proj.projectId)}
                    className="w-full text-right flex flex-col flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-2xl"
                  >
                    <div className="relative aspect-[16/9] w-full overflow-hidden bg-surface-elevated">
                      {!imgBroken ? (
                        <img
                          src={coverSrc}
                          alt={proj.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [proj.projectId]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-surface-elevated to-surface-inset">
                          <Clapperboard className="w-8 h-8 text-ink-muted/60" />
                        </div>
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20"
                      />
                    </div>

                    <div className="p-4 flex items-start justify-between gap-3 w-full">
                      <div className="min-w-0 space-y-1">
                        <h2 className="text-sm font-bold text-ink font-display truncate">
                          {proj.title}
                        </h2>
                        <p className="text-xs text-ink-secondary truncate">
                          {proj.directorName || 'کارگردان تعیین‌نشده'}
                        </p>
                      </div>

                      <span className="text-[11px] font-medium text-ink-muted whitespace-nowrap shrink-0 pt-0.5">
                        {PROJECT_STATUS_LABELS[proj.status]}
                      </span>
                    </div>
                  </button>
                </motion.article>
              );
            })}

            {canCreate && !hasFilters && (
              <motion.button
                type="button"
                variants={dashboardCardVariants}
                whileHover={{ y: -3, transition: STUDIO_SPRING_HOVER }}
                whileTap={cardTapMotion}
                onClick={() => setCreateOpen(true)}
                className="min-h-[220px] rounded-2xl border border-dashed border-line-strong hover:border-accent-border bg-surface/40 hover:bg-surface flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer group"
              >
                <Plus className="w-6 h-6 text-accent-text transition-transform group-hover:scale-110" />
                <span className="text-xs font-semibold text-ink-secondary group-hover:text-ink">
                  پروژه جدید
                </span>
              </motion.button>
            )}
          </motion.section>
        )}
      </main>

      <ProjectFormModal
        open={createOpen}
        mode="create"
        onClose={() => setCreateOpen(false)}
        onCreate={onCreateProject}
      />

      <ProjectFormModal
        open={Boolean(editingProject)}
        mode="edit"
        initialProject={editingProject}
        onClose={() => setEditingProject(null)}
        onUpdate={onUpdateProject}
      />
    </div>
  );
};
