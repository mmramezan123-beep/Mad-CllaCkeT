import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Film,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { parseProjectMutationError } from '../domain/projectPayload';
import {
  ClacketProject,
  PRODUCTION_TYPE_LABELS,
  RoleLevel,
} from '../types/clacket';
import { formatJalaliShort, toPersianDigits } from '../utils/jalali';
import {
  PROJECT_STATUS_LABELS,
  ProjectFormModal,
  ProjectPatchInput,
  ProjectPayloadInput,
} from './ProjectFormModal';

interface ProjectSwitcherProps {
  projects: ClacketProject[];
  activeProjectId: string;
  roleLevel: RoleLevel;
  onSelectProject: (projectId: string) => void;
  onOpenHub?: () => void;
  onCreateProject: (
    payload: ProjectPayloadInput,
    withStarterTemplate: boolean
  ) => Promise<void>;
  onUpdateProject?: (
    projectId: string,
    patch: ProjectPatchInput
  ) => Promise<void>;
  onDeleteProject?: (projectId: string) => Promise<void>;
}

export function ProjectSwitcher({
  projects,
  activeProjectId,
  roleLevel,
  onSelectProject,
  onOpenHub,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
}: ProjectSwitcherProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ClacketProject | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<{ title: string; detail: string } | null>(null);

  const activeProject =
    projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null;

  const canCreate = roleLevel === 'L1';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setDropdownOpen((v) => !v);
          setConfirmDeleteId(null);
          setDeleteError(null);
        }}
        className="flex items-center gap-2 rounded-xl border border-studio-border bg-studio-elevated/85 px-2.5 py-1.5 text-xs transition hover:border-[var(--accent)]/60 cursor-pointer"
        title="تغییر یا مدیریت پروژه‌های سینمایی"
      >
        <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
          <Film className="h-3.5 w-3.5" />
        </div>
        <div className="hidden text-right sm:block">
          <div className="max-w-[150px] truncate font-bold text-studio-text">
            {activeProject?.title ?? 'کلاکت'}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-studio-muted whitespace-nowrap">
            <span>
              {activeProject
                ? PRODUCTION_TYPE_LABELS[activeProject.productionType]
                : 'فیلم سینمایی بلند'}
            </span>
            <span>·</span>
            <span>
              {activeProject
                ? PROJECT_STATUS_LABELS[activeProject.status]
                : 'در حال فیلم‌برداری'}
            </span>
          </div>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-studio-muted" />
      </button>

      {dropdownOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => {
              setDropdownOpen(false);
              setConfirmDeleteId(null);
            }}
          />
          <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-2xl border border-studio-border bg-studio-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-studio-border px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-studio-text">
                <FolderKanban className="h-4 w-4 text-[var(--accent)]" />
                <span>پروژه‌ها ({toPersianDigits(projects.length || 1)})</span>
              </div>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => {
                    setDropdownOpen(false);
                    setDeleteError(null);
                    setCreateOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2 py-1 text-[11px] font-bold text-[var(--cl-accent-ink)] transition hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>پروژه جدید</span>
                </button>
              )}
            </div>

            {deleteError && (
              <div className="mx-2 mt-2 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-500">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold">{deleteError.title}</div>
                  <div className="mt-0.5 break-words text-[10px] opacity-90">
                    {deleteError.detail}
                  </div>
                </div>
              </div>
            )}

            <div className="max-h-72 space-y-1 overflow-y-auto p-2">
              {projects.map((proj) => {
                const isSelected = proj.projectId === activeProjectId;
                const canDeleteThis =
                  canCreate &&
                  Boolean(onDeleteProject) &&
                  proj.projectId !== 'clacket_main' &&
                  projects.length > 1;
                return (
                  <div
                    key={proj.projectId}
                    className={`flex w-full items-start justify-between gap-2 rounded-xl border p-2.5 text-right transition ${
                      isSelected
                        ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)]'
                        : 'border-transparent hover:border-studio-border hover:bg-studio-elevated/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(proj.projectId);
                        setDropdownOpen(false);
                      }}
                      className="min-w-0 flex-1 text-right cursor-pointer"
                    >
                      <div className="truncate text-xs font-bold text-studio-text">
                        {proj.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-studio-muted tabular-nums">
                        <span>{PRODUCTION_TYPE_LABELS[proj.productionType]}</span>
                        <span>·</span>
                        <span>{PROJECT_STATUS_LABELS[proj.status]}</span>
                        <span>·</span>
                        <span>شروع {formatJalaliShort(proj.startDateIso)}</span>
                      </div>
                      {proj.directorName && (
                        <div className="mt-0.5 text-[10px] text-studio-muted">
                          کارگردان: {proj.directorName}
                        </div>
                      )}
                    </button>
                    <div className="flex shrink-0 items-center gap-1 pt-0.5">
                      {isSelected && <Check className="h-4 w-4 text-[var(--accent)]" />}
                      {canCreate && onUpdateProject && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProject(proj);
                            setDropdownOpen(false);
                          }}
                          title="ویرایش مشخصات پروژه"
                          className="rounded-lg p-1 text-studio-muted hover:bg-studio-elevated hover:text-studio-text cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canDeleteThis &&
                        (confirmDeleteId === proj.projectId ? (
                          <button
                            type="button"
                            onClick={async () => {
                              setDeleteError(null);
                              try {
                                await onDeleteProject?.(proj.projectId);
                                setConfirmDeleteId(null);
                                setDropdownOpen(false);
                              } catch (err) {
                                setConfirmDeleteId(null);
                                setDeleteError(parseProjectMutationError(err));
                              }
                            }}
                            className="rounded-lg bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-500 hover:bg-rose-500/30 cursor-pointer"
                          >
                            حذف؟
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(proj.projectId)}
                            title="حذف پروژه"
                            className="rounded-lg p-1 text-studio-muted hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {onOpenHub && (
              <div className="border-t border-studio-border p-2">
                <button
                  type="button"
                  onClick={() => {
                    setDropdownOpen(false);
                    onOpenHub();
                  }}
                  className="w-full h-9 px-3 rounded-xl text-xs font-medium text-studio-text hover:bg-studio-elevated flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span>مشاهده همه پروژه‌ها</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--accent)]" />
                </button>
              </div>
            )}
          </div>
        </>
      )}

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
}
