import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Bot,
  CalendarRange,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Film,
  FolderKanban,
  KanbanSquare,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  Maximize2,
  Menu,
  MessageSquare,
  Mic,
  Minimize2,
  Monitor,
  Package,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Scissors,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  TableProperties,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  getAuthHeaders,
  PROJECT_ID,
  testFirestoreConnection,
} from './firebase';
import {
  batchImportScriptScenes,
  cascadeUpdateTasksForScene,
  confirmCallSheetRsvp,
  createAutomationRule,
  createAvailabilityBlock,
  createBudgetItem,
  createCallSheet,
  createContinuityTake,
  createCrewMember,
  createDailiesReview,
  createDailyReport,
  createDepartmentPackage,
  createDitBackupLog,
  createEquipmentItem,
  createExtraPerson,
  createFestivalTarget,
  createLocation,
  createLookbookAsset,
  createProject,
  createProjectDocument,
  createPurchaseOrder,
  createScheduleScene,
  createStoryboardShot,
  createTask,
  createTimecard,
  createVoiceWasteTask,
  deleteActorScriptNote,
  deleteAutomationRule,
  deleteAvailabilityBlock,
  deleteBudgetItem,
  deleteChannelMessage,
  deleteContinuityTake,
  deleteCrewMember,
  deleteDailyReport,
  deleteDepartmentPackage,
  deleteDitBackupLog,
  deleteEquipmentItem,
  deleteExtraPerson,
  deleteFestivalTarget,
  deleteLocation,
  deleteLookbookAsset,
  deleteProject,
  deleteProjectDocument,
  deletePurchaseOrder,
  deleteScheduleScene,
  deleteStoryboardShot,
  deleteTask,
  deleteTimecard,
  deleteVoiceWasteTask,
  dispatchNotification,
  ensureUserAndSeedWorkspace,
  incrementAutomationRuleRuns,
  markNotificationRead,
  sendChannelMessage,
  syncCallSheetFromScenes,
  toggleAutomationRule,
  toggleMessagePin,
  updateAvailabilityBlock,
  updateBudgetItem,
  updateBudgetItemHotCost,
  updateContinuityTake,
  updateCrewMemberStatusOrRole,
  updateDailiesReviewComments,
  updateDailiesReviewMedia,
  updateDailiesReviewStatus,
  updateDailyReport,
  updateDepartmentPackage,
  updateDitBackupLog,
  updateEquipmentStatus,
  updateExtraPerson,
  updateFestivalTargetStatus,
  updateLocation,
  updateLookbookAsset,
  updatePostStage,
  updateProject,
  updateProjectDocument,
  updatePurchaseOrderStatus,
  updateScheduleScene,
  updateScriptBreakdownLinedCoverage,
  updateStoryboardShot,
  updateTaskMetadata,
  updateTaskStagesAndStatus,
  updateTaskStatus,
  updateTimecardStatus,
  updateUserAccountRbac,
  updateVoiceWasteEntry,
  updateVoiceWasteTaskStatus,
  upsertActorScriptNote,
  upsertScriptBreakdown,
  writeAuditLog,
} from './services/firestoreService';
import { planSceneMoveTaskCascade } from './domain/productionEngines';
import { urgencyToTaskPriority } from './domain/voiceWastePipeline';
import {
  listOfflineVoiceQueue,
  removeOfflineVoiceQueueItem,
} from './utils/offlineQueue';
import {
  AiAnalysisResponse,
  AiBottleneckItem,
  AiScriptImportScene,
  AuditSeverity,
  BreakdownElement,
  BudgetItem,
  DailiesComment,
  DailiesReview,
  DailyReport,
  DEPARTMENT_LABELS,
  DepartmentId,
  ProductionLocation,
  ProductionPhase,
  ProductionTask,
  ROLE_LABELS,
  RoleLevel,
  ScheduleScene,
  TaskPriority,
  TaskStage,
  TaskStatus,
  TaskVisibility,
  UserAccount,
} from './types/clacket';
import { formatJalaliDate, toPersianDigits } from './utils/jalali';
import { useWorkspace } from './context/WorkspaceContext';
import { useProductionData } from './hooks/useProductionData';
import { WorkspaceCustomizerDrawer } from './components/WorkspaceCustomizerDrawer';
import { LoginScreen } from './components/LoginScreen';
import { StripboardTimelineView } from './components/StripboardTimelineView';
import { AiCallSheetDraftResult, CallSheetView } from './components/CallSheetView';
import { DailyReportsView } from './components/DailyReportsView';
import { TasksPipelineView } from './components/TasksPipelineView';
import { BudgetHotCostView } from './components/BudgetHotCostView';
import { MessagingNotificationsView } from './components/MessagingNotificationsView';
import { DocumentsVaultView } from './components/DocumentsVaultView';
import { CrewPerformanceView } from './components/CrewPerformanceView';
import { AiCopilotAutomationView } from './components/AiCopilotAutomationView';
import { StoryboardStudioView } from './components/StoryboardStudioView';
import { ProjectSwitcher } from './components/ProjectSwitcherModal';
import { ProjectHubView } from './components/ProjectHubView';
import { ProjectAdminSetupView } from './components/ProjectAdminSetupView';
import { RoleHomeView } from './components/RoleHomeView';
import { writeProjectSeenTimestamp } from './domain/projectHubBadges';
import { ScriptBreakdownView } from './components/ScriptBreakdownView';
import { DoodMatrixView } from './components/DoodMatrixView';
import { ContinuitySlateView } from './components/ContinuitySlateView';
import { DailiesReviewView } from './components/DailiesReviewView';
import { LocationsScoutingView } from './components/LocationsScoutingView';
import { EquipmentRentalView } from './components/EquipmentRentalView';
import { CommandPaletteModal, PaletteQuickAction } from './components/CommandPaletteModal';
import {
  PrintableProductionSheet,
  PrintableSheetKind,
} from './components/PrintableProductionSheet';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DirectorMonitorView } from './components/DirectorMonitorView';
import { ExtrasManagementView } from './components/ExtrasManagementView';
import { LookbookLockerView } from './components/LookbookLockerView';
import { VoiceWasteModal } from './components/VoiceWasteModal';
import { DirectorCopilotDrawer } from './components/DirectorCopilotDrawer';

import { RoleAccessMatrixModal } from './components/RoleAccessMatrixModal';
import {
  getAccessibleNavItems,
  getGroupedNav,
  NAV_GROUPS,
  NAV_ITEMS,
  NavGroupId,
  NavIconKey,
  ROLE_PREVIEW_PRESETS,
  resolveEffectiveProjectRole,
  TabId,
} from './config/navigationCatalog';

const NAV_ICON_MAP: Record<NavIconKey, React.FC<{ className?: string }>> = {
  LayoutDashboard,
  Bot,
  Scissors,
  TableProperties,
  Film,
  Palette,
  CalendarRange,
  MapPin,
  Package,
  ClipboardCheck,
  Monitor,
  ListChecks,
  Users,
  FileSpreadsheet,
  Video,
  FileText,
  KanbanSquare,
  MessageSquare,
  Wallet,
};

const ACTIVE_PROJECT_KEY = 'clacket_active_project_id';

export default function App() {
  const { prefs, toggleSidebar, toggleFocusMode } = useWorkspace();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [bootingWorkspace, setBootingWorkspace] = useState(false);

  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_PROJECT_KEY) || PROJECT_ID;
    } catch {
      return PROJECT_ID;
    }
  });

  // Entry screen: Projects Hub ('hub') -> inside a specific project workspace ('project')
  const [workspaceView, setWorkspaceView] = useState<'hub' | 'project'>('hub');
  // Admin launchpad opened right after creating a project (or via sidebar settings button for L1)
  const [projectSetupOpen, setProjectSetupOpen] = useState(false);
  const [newlyCreatedProjectId, setNewlyCreatedProjectId] = useState<string | null>(null);
  // Admin role simulator (only available when actual account is L1)
  const [previewPresetId, setPreviewPresetId] = useState<string>('L1_admin');
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [roleMatrixOpen, setRoleMatrixOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Partial<Record<NavGroupId, boolean>>>({});
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [selectedCallSheetId, setSelectedCallSheetId] = useState<string>('');
  const [selectedPrintDpr, setSelectedPrintDpr] = useState<DailyReport | null>(null);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Print / PDF sheet state
  const [printKind, setPrintKind] = useState<PrintableSheetKind | null>(null);
  const [printContinuityDay, setPrintContinuityDay] = useState<number | undefined>(undefined);

  // Real-time project-scoped Firestore data (RBAC-hardened listeners)
  const {
    projects,
    projectsLoaded,
    users,
    crew,
    crewPrivateMap,
    scenes,
    callSheets,
    rsvps,
    dailyReports,
    tasks,
    budgetItems,
    documents,
    messages,
    notifications,
    automationRules,
    storyboardShots,
    scriptBreakdowns,
    continuityTakes,
    dailiesReviews,
    locations,
    equipmentItems,
    timecards,
    purchaseOrders,
    extras,
    lookbookAssets,
    deptPackages,
    availabilities,
    voiceWasteTasks,
    postStages,
    festivalTargets,
    auditLogs,
    actorScriptNotes,
    ditBackupLogs,
  } = useProductionData(user, account, activeProjectId, selectedCallSheetId || undefined);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  };

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setSelectedCallSheetId('');
    try {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
    } catch {
      // Ignore storage quota errors
    }
    const target = projects.find((p) => p.projectId === projectId);
    if (target) {
      showToast(`فضای کار به پروژه «${target.title}» منتقل شد.`);
    }
  };

  const triggerPrintSheet = (kind: PrintableSheetKind, continuityDay?: number) => {
    setPrintContinuityDay(continuityDay);
    setPrintKind(kind);
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 120);
    });
  };

  useEffect(() => {
    const onAfterPrint = () => {
      setPrintKind(null);
      setSelectedPrintDpr(null);
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+K Command Palette, Shift+F Focus Mode, Escape closes overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setCustomizerOpen(false);
        setNotifOpen(false);
        setMobileNavOpen(false);
        setRoleMatrixOpen(false);
        return;
      }

      if (!isInput && e.shiftKey && (e.key === 'F' || e.key === 'f')) {
        e.preventDefault();
        toggleFocusMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleFocusMode]);

  // Sync queued offline Voice Waste reports when browser connectivity is online
  useEffect(() => {
    let active = true;
    const syncOfflineVoice = async () => {
      const items = await listOfflineVoiceQueue();
      if (!active) return;
      setPendingOfflineCount(items.length);
      if (!user || !navigator.onLine || items.length === 0) return;
      let synced = 0;
      for (const item of items) {
        try {
          await createVoiceWasteTask(user.uid, item.projectId || activeProjectId, {
            title: item.title,
            transcript: item.transcript,
            department: item.department,
            urgency: item.urgency,
            sceneNumber: item.sceneNumber,
            source: item.source,
            status: 'raw',
            createdByUid: user.uid,
            createdByName: item.createdByName,
          });
          await removeOfflineVoiceQueueItem(item.id);
          synced += 1;
        } catch {
          // Stop if network drops mid-sync
          break;
        }
      }
      if (!active) return;
      const remaining = await listOfflineVoiceQueue();
      if (!active) return;
      setPendingOfflineCount(remaining.length);
      if (synced > 0) {
        showToast(`${toPersianDigits(synced)} گزارش صوتی آفلاین سرصحنه با Firestore همگام شد.`);
      }
    };

    void syncOfflineVoice();
    const onOnline = () => {
      void syncOfflineVoice();
    };
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
    };
  }, [user, activeProjectId]);

  // Boot connectivity check + Firebase Auth listener
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        setBootingWorkspace(true);
        try {
          const acc = await ensureUserAndSeedWorkspace(
            fbUser.uid,
            fbUser.displayName || 'کاربر کلاکت',
            fbUser.email
          );
          setAccount(acc);
        } finally {
          setBootingWorkspace(false);
          setAuthReady(true);
        }
      } else {
        setAccount(null);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Fallback to clacket_main if persisted projectId no longer exists
  useEffect(() => {
    if (projects.length > 0 && !projects.some((p) => p.projectId === activeProjectId)) {
      setActiveProjectId(projects[0].projectId);
    }
  }, [projects, activeProjectId]);

  const resolvedProjectRole = useMemo(
    () =>
      resolveEffectiveProjectRole({
        userEmail: user?.email,
        userUid: user?.uid,
        account,
        projectCrew: crew,
        bootstrappedAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
      }),
    [user, account, crew]
  );

  const actualRole: RoleLevel = resolvedProjectRole.role;
  const isSimulatingRole = actualRole === 'L1' && previewPresetId !== 'L1_admin';

  const activePreset = useMemo(() => {
    if (actualRole !== 'L1') {
      return {
        id: 'project_actual',
        label: resolvedProjectRole.jobTitle,
        role: resolvedProjectRole.role,
        dept: resolvedProjectRole.department,
        memberId: resolvedProjectRole.memberId,
        jobTitle: resolvedProjectRole.jobTitle,
      };
    }
    return ROLE_PREVIEW_PRESETS.find((p) => p.id === previewPresetId) ?? ROLE_PREVIEW_PRESETS[0];
  }, [actualRole, resolvedProjectRole, previewPresetId]);

  const effectiveRole = activePreset.role;
  const effectiveDept = activePreset.dept;
  const effectiveJobTitle = isSimulatingRole ? activePreset.jobTitle : resolvedProjectRole.jobTitle;
  const roleSourceLabel = isSimulatingRole
    ? 'نمای شبیه‌سازی‌شده'
    : resolvedProjectRole.sourceLabel;

  const allowedNavItems = useMemo(() => getAccessibleNavItems(effectiveRole), [effectiveRole]);
  const groupedNav = useMemo(() => getGroupedNav(effectiveRole), [effectiveRole]);

  const toggleGroupCollapsed = (groupId: NavGroupId) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  useEffect(() => {
    if (!allowedNavItems.some((item) => item.id === activeTab)) {
      setActiveTab('overview');
    }
  }, [allowedNavItems, activeTab]);

  // Auto-expand the category containing the currently active tab
  useEffect(() => {
    const activeMeta = NAV_ITEMS.find((item) => item.id === activeTab);
    if (activeMeta && collapsedGroups[activeMeta.group]) {
      setCollapsedGroups((prev) => ({ ...prev, [activeMeta.group]: false }));
    }
  }, [activeTab]);

  const activeCallSheet = useMemo(
    () => callSheets.find((c) => c.callSheetId === selectedCallSheetId) ?? callSheets[0] ?? null,
    [callSheets, selectedCallSheetId]
  );
  const activeProject = useMemo(
    () => projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const relevantNotifications = useMemo(() => {
    return notifications.filter(
      (n) =>
        n.targetScope === 'all' ||
        n.targetScope === effectiveRole ||
        effectiveRole === 'L1'
    );
  }, [notifications, effectiveRole]);

  const unreadNotifications = useMemo(() => {
    if (!user) return [];
    return relevantNotifications.filter((n) => !n.readByUids.includes(user.uid));
  }, [relevantNotifications, user]);

  const visibleNotifications = useMemo(() => {
    if (notifFilter === 'unread') return unreadNotifications;
    return relevantNotifications;
  }, [notifFilter, unreadNotifications, relevantNotifications]);

  // ==========================
  // Domain Action Handlers
  // ==========================
  const actorName = account?.displayName || user?.displayName || 'کاربر کلاکت';

  const logAudit = (
    action: string,
    entityType: string,
    entityId: string,
    summary: string,
    severity: AuditSeverity = 'info'
  ) => {
    if (!user || actualRole === 'L4') return;
    void writeAuditLog(user.uid, activeProjectId, user.uid, actorName, actualRole, {
      action,
      entityType,
      entityId,
      summary,
      severity,
    });
  };

  const handleMarkAllRead = async () => {
    if (!user || unreadNotifications.length === 0) return;
    await Promise.all(unreadNotifications.slice(0, 15).map((n) => markNotificationRead(n, user.uid)));
    showToast('تمام اعلان‌ها به عنوان خوانده‌شده ثبت شد.');
  };

  const handleUpdateScene = async (
    scene: ScheduleScene,
    patch: Partial<
      Pick<ScheduleScene, 'shootDay' | 'shootDateIso' | 'status' | 'conflictNote' | 'locked' | 'revisionColor'>
    >
  ) => {
    if (!user) return;
    await updateScheduleScene(scene.sceneId, patch);

    // Stripboard -> Tasks automatic date/shootDay cascade & dependency conflict check
    const shootDayChanged = patch.shootDay !== undefined && patch.shootDay !== scene.shootDay;
    const shootDateChanged =
      patch.shootDateIso !== undefined && patch.shootDateIso !== scene.shootDateIso;
    let cascadedCount = 0;
    let conflictCount = 0;

    if (shootDayChanged || shootDateChanged) {
      const nextDay = patch.shootDay ?? scene.shootDay;
      const nextDate = patch.shootDateIso ?? scene.shootDateIso;
      const cascadeUpdates = planSceneMoveTaskCascade(scene, nextDay, nextDate, tasks);

      if (cascadeUpdates.length > 0) {
        await cascadeUpdateTasksForScene(cascadeUpdates);
        cascadedCount = cascadeUpdates.length;

        const conflicting = cascadeUpdates.filter((u) => u.dependencyConflictTitles.length > 0);
        conflictCount = conflicting.length;
        if (conflictCount > 0) {
          const conflictSummary = conflicting
            .slice(0, 2)
            .map(
              (c) =>
                `«${c.taskTitle}» ← پیش‌نیاز: ${c.dependencyConflictTitles.slice(0, 2).join('، ')}`
            )
            .join(' | ');
          await dispatchNotification(
            user.uid,
            user.uid,
            {
              targetScope: 'L2',
              targetDepartment: 'production',
              title: `تداخل پیش‌نیاز تسک‌ها پس از جابه‌جایی سکانس ${scene.sceneNumber}`,
              body: `سکانس به روز ${toPersianDigits(nextDay)} منتقل شد و ${toPersianDigits(conflictCount)} تسک با پیش‌نیاز باز تداخل زمانی پیدا کرد: ${conflictSummary}`,
              kind: 'bottleneck',
              severity: 'warning',
            },
            activeProjectId
          );
        }
      }

      logAudit(
        'scene.reschedule',
        'scheduleScene',
        scene.sceneId,
        `جابه‌جایی سکانس ${scene.sceneNumber} از روز ${toPersianDigits(scene.shootDay)} به روز ${toPersianDigits(nextDay)}${cascadedCount > 0 ? ` (همگام‌سازی خودکار ${toPersianDigits(cascadedCount)} تسک)` : ''}`,
        conflictCount > 0 ? 'warning' : 'info'
      );
    }

    if (patch.status === 'wrapped' && scene.status !== 'wrapped') {
      logAudit(
        'scene.wrap',
        'scheduleScene',
        scene.sceneId,
        `پایان فیلم‌برداری (Wrap) سکانس ${scene.sceneNumber} — ${scene.title}`,
        'info'
      );
      const wrapRule = automationRules.find((r) => r.enabled && r.triggerEvent === 'scene_wrapped');
      if (wrapRule && (actualRole === 'L1' || actualRole === 'L2')) {
        await createTask(
          user.uid,
          user.uid,
          {
            title: `تحویل راش و تدوین اولیه سکانس ${scene.sceneNumber} (${scene.title})`,
            description: `ایجاد خودکار توسط قانون اتومیشن «${wrapRule.name}» پس از Wrap سکانس.`,
            phase: 'post_production',
            department: 'editing',
            sceneNumber: scene.sceneNumber,
            assigneeMemberId: 'crew_06',
            assigneeName: 'الهام نادری',
            priority: 'high',
            dueDateIso: new Date().toISOString().slice(0, 10),
            stages: [
              { id: `st_${Date.now()}_1`, title: 'دریافت هارد راش و چک‌سام فایل‌ها (DIT)', done: false },
              { id: `st_${Date.now()}_2`, title: 'ساخت پروکسی و سینک صدای سرصحنه', done: false },
              { id: `st_${Date.now()}_3`, title: 'ارسال راف‌کات برای بازبینی کارگردان', done: false },
            ],
          },
          activeProjectId
        );
        await toggleAutomationRule(wrapRule.ruleId, true, wrapRule.runsCount + 1);
        await dispatchNotification(
          user.uid,
          user.uid,
          {
            targetScope: 'L2',
            targetDepartment: 'editing',
            title: `اتومیشن فعال شد: Wrap سکانس ${scene.sceneNumber}`,
            body: `تسک اینجست راش و تدوین اولیه به‌صورت خودکار برای دپارتمان تدوین ایجاد شد.`,
            kind: 'automation',
            severity: 'info',
          },
          activeProjectId
        );
        showToast(`سکانس ${scene.sceneNumber} بسته شد و تسک تدوین خودکار ساخته شد.`);
        return;
      }
    }

    if (cascadedCount > 0) {
      showToast(
        conflictCount > 0
          ? `سکانس ${scene.sceneNumber} منتقل و ${toPersianDigits(cascadedCount)} تسک همگام شد (${toPersianDigits(conflictCount)} هشدار تداخل پیش‌نیاز).`
          : `سکانس ${scene.sceneNumber} منتقل و ${toPersianDigits(cascadedCount)} تسک مرتبط روی تایم‌لاین به‌روزرسانی شد.`
      );
      return;
    }

    showToast(`تغییرات سکانس ${scene.sceneNumber} ذخیره شد.`);
  };

  const handleSyncToCallSheet = async (dayNumber: number, daySceneIds: string[]) => {
    if (!user || !activeCallSheet) return;
    await syncCallSheetFromScenes(activeCallSheet, daySceneIds);
    await dispatchNotification(
      user.uid,
      user.uid,
      {
        targetScope: 'all',
        targetDepartment: 'all',
        title: `همگام‌سازی آفیش روز ${toPersianDigits(dayNumber)}`,
        body: `فهرست سکانس‌های کال‌شیت از Stripboard به‌روزرسانی شد.`,
        kind: 'callsheet',
        severity: 'info',
      },
      activeProjectId
    );
    showToast('کال‌شیت با Stripboard همگام‌سازی و اعلان ارسال شد.');
  };

  const handleToggleStage = async (task: ProductionTask, stageId: string) => {
    if (!user) return;
    const nextStages = task.stages.map((st) =>
      st.id === stageId
        ? {
            ...st,
            done: !st.done,
            completedBy: !st.done ? actorName : undefined,
            completedAtIso: !st.done ? new Date().toISOString().slice(0, 10) : undefined,
          }
        : st
    );
    await updateTaskStagesAndStatus(task, nextStages);

    const allDone = nextStages.length > 0 && nextStages.every((s) => s.done);
    if (allDone && task.department === 'art_support') {
      const rule = automationRules.find((r) => r.enabled && r.triggerEvent === 'task_completed');
      if (rule) {
        await dispatchNotification(
          user.uid,
          user.uid,
          {
            targetScope: 'L2',
            targetDepartment: 'cinematography',
            title: `تکمیل مراحل تسک صحنه: ${task.title}`,
            body: `تمام مراحل دکور/هنری ثبت شد؛ صحنه آماده نورپردازی و تست کادر است.`,
            kind: 'automation',
            severity: 'info',
          },
          activeProjectId
        );
        await toggleAutomationRule(rule.ruleId, true, rule.runsCount + 1);
      }
    }
    showToast('مرحله تسک به‌روزرسانی شد.');
  };

  const handleAddStage = async (task: ProductionTask, stageTitle: string) => {
    const nextStages: TaskStage[] = [
      ...task.stages,
      { id: `st_${Date.now()}`, title: stageTitle, done: false },
    ];
    await updateTaskStagesAndStatus(task, nextStages);
    showToast('مرحله جدید به چک‌لیست اضافه شد.');
  };

  const handleUpdateHotCost = async (
    item: BudgetItem,
    actualToman: number,
    hotCostToman: number
  ) => {
    if (!user) return;
    await updateBudgetItemHotCost(item.itemId, actualToman, hotCostToman);
    const ratio = item.plannedToman > 0 ? (actualToman + hotCostToman) / item.plannedToman : 0;
    if (ratio > 1.1) {
      const rule = automationRules.find((r) => r.enabled && r.triggerEvent === 'budget_overrun');
      await dispatchNotification(
        user.uid,
        user.uid,
        {
          targetScope: 'L1',
          targetDepartment: 'management',
          title: `هشدار سرریز هزینه داغ در حساب ${item.accountCode}`,
          body: `مجموع واقعی و Hot Cost ردیف «${item.title}» از آستانه +۱۰٪ بودجه مصوب عبور کرد.`,
          kind: 'budget',
          severity: 'critical',
        },
        activeProjectId
      );
      if (rule) {
        await toggleAutomationRule(rule.ruleId, true, rule.runsCount + 1);
      }
      logAudit(
        'budget.hotcost_overrun',
        'budgetItem',
        item.itemId,
        `ثبت Hot Cost با سرریز +۱۰٪ در حساب ${item.accountCode} («${item.title}»)`,
        'critical'
      );
      showToast('هزینه داغ ثبت شد و هشدار سرریز (+۱۰٪) برای L1 ارسال گردید.');
    } else {
      logAudit(
        'budget.hotcost_update',
        'budgetItem',
        item.itemId,
        `به‌روزرسانی هزینه واقعی و Hot Cost ردیف «${item.title}» (حساب ${item.accountCode})`,
        'warning'
      );
      showToast('مبالغ واقعی و هزینه داغ ذخیره شد.');
    }
  };

  const handleRunAiAnalysis = async (
    mode: 'bottleneck' | 'what_if',
    scenarioPrompt?: string
  ): Promise<AiAnalysisResponse> => {
    const snapshot = {
      project: activeProject?.title ?? 'پروژه سینمایی سایه‌های نوفل‌لوشاتو',
      todayJalali: formatJalaliDate(new Date(), 'long'),
      crewSummary: {
        total: crew.length,
        L1: crew.filter((c) => c.roleLevel === 'L1').length,
        L2: crew.filter((c) => c.roleLevel === 'L2').length,
        L3: crew.filter((c) => c.roleLevel === 'L3').length,
        L4: crew.filter((c) => c.roleLevel === 'L4').length,
      },
      callSheetRsvp: {
        shootDay: activeCallSheet?.shootDay,
        confirmed: rsvps.filter((r) => r.confirmed).length,
        pending: rsvps.filter((r) => !r.confirmed).length,
      },
      scenes: scenes.map((s) => ({
        number: s.sceneNumber,
        title: s.title,
        day: s.shootDay,
        intExt: s.intExt,
        dayNight: s.dayNight,
        eighths: s.eighths,
        status: s.status,
        conflictNote: s.conflictNote,
      })),
      dailyReports: dailyReports.slice(0, 3).map((r) => ({
        day: r.shootDay,
        plannedEighths: r.plannedEighths,
        shotEighths: r.shotEighths,
        delayMinutes: r.delayMinutes,
        delayReason: r.delayReason,
      })),
      tasks: tasks.map((t) => ({
        title: t.title,
        department: t.department,
        status: t.status,
        priority: t.priority,
        progressPercent: t.progressPercent,
        assignee: t.assigneeName,
      })),
      budget:
        effectiveRole === 'L1'
          ? budgetItems.map((b) => ({
              code: b.accountCode,
              title: b.title,
              plannedToman: b.plannedToman,
              actualToman: b.actualToman,
              hotCostToman: b.hotCostToman,
            }))
          : [],
    };

    const headers = await getAuthHeaders();
    const res = await fetch('/api/ai/analyze', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        snapshot,
        mode,
        scenarioPrompt,
        roleLevel: effectiveRole,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.error || 'پاسخ نامعتبر از سرویس تحلیل هوشمند');
    }
    return json.data as AiAnalysisResponse;
  };

  const handleRunAiBreakdown = async (
    sceneTitle: string,
    scriptText: string
  ): Promise<{ elements: BreakdownElement[]; notes?: string }> => {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/ai/breakdown', {
      method: 'POST',
      headers,
      body: JSON.stringify({ sceneTitle, scriptText }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.error || 'خطا در استخراج هوشمند عناصر فیلم‌نامه');
    }
    return {
      elements: (json.data?.elements ?? []) as BreakdownElement[],
      notes: json.data?.notes,
    };
  };

  const handleAiImportFullScript = async (opts: {
    rawScript: string;
    episodeNumber?: number;
    pdfBase64?: string;
    fileName?: string;
  }): Promise<AiScriptImportScene[]> => {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/ai/script-import', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        rawScript: opts.rawScript,
        defaultEpisode: opts.episodeNumber ? String(opts.episodeNumber) : undefined,
        pdfBase64: opts.pdfBase64,
        fileName: opts.fileName,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.error || 'خطا در تحلیل و استخراج سکانس‌های فیلم‌نامه');
    }
    return (json.data?.scenes ?? []) as AiScriptImportScene[];
  };

  const handleAiGenerateCallSheetDraft = async (
    shootDay: number,
    dayScenes: ScheduleScene[],
    location?: ProductionLocation
  ): Promise<AiCallSheetDraftResult | null> => {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/ai/callsheet-draft', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        projectTitle: activeProject?.title ?? 'کلاکت',
        shootDay,
        dateIso: dayScenes[0]?.shootDateIso || new Date().toISOString().slice(0, 10),
        locationName: location?.name || dayScenes[0]?.location || 'لوکیشن اصلی',
        scenes: dayScenes.map((s) => ({
          sceneNumber: s.sceneNumber,
          title: s.title,
          intExt: s.intExt,
          dayNight: s.dayNight,
          eighths: s.eighths,
        })),
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok || !json.data) {
      throw new Error(json.error || 'خطا در تولید پیش‌نویس هوشمند کال‌شیت');
    }
    return json.data as AiCallSheetDraftResult;
  };

  const handleCreateCallSheetForDay = async (dayNumber: number, dayScenes: ScheduleScene[]) => {
    if (!user) return;
    const primaryLocationName = dayScenes[0]?.location || 'لوکیشن اصلی';
    const matchedLoc = locations.find(
      (l) => l.name === primaryLocationName || l.locationId === dayScenes[0]?.locationId
    );
    const newId = await createCallSheet(
      user.uid,
      activeProjectId,
      {
        shootDay: dayNumber,
        dateIso: dayScenes[0]?.shootDateIso || new Date().toISOString().slice(0, 10),
        title: `آفیش روز ${toPersianDigits(dayNumber)} — ${primaryLocationName}`,
        location: primaryLocationName,
        locationAddress: matchedLoc?.address || '',
        locationMapUrl: matchedLoc?.mapUrl,
        locationId: matchedLoc?.locationId,
        nearestHospital: 'بیمارستان مهر تهران (اورژانس شبانه‌روزی)',
        parkingNotes: matchedLoc?.parkingNotes || 'پارکینگ عوامل و ماشین‌های فنی طبق هماهنگی مدیر لوکیشن',
        weatherSummary: 'نیمه‌ابری · ۱۸ تا ۲۴ درجه',
        sunrise: '۰۵:۴۵',
        sunset: '۱۹:۱۰',
        generalCallTime: '۰۷:۰۰',
        deptCallTimes: {
          management: '۰۷:۰۰',
          production: '۰۶:۳۰',
          cinematography: '۰۶:۴۵',
          art_support: '۰۶:۳۰',
          editing: '۰۸:۰۰',
          crew: '۰۷:۰۰',
        },
        sceneIds: dayScenes.map((s) => s.sceneId),
        safetyNotes: 'رعایت ایمنی برق، عبور ایمن کابل‌ها و اعلام پایان کار به منشی صحنه الزامی است.',
        published: false,
      },
      crew
    );
    setSelectedCallSheetId(newId);
    setActiveTab('callsheet');
    showToast(`کال‌شیت روز ${toPersianDigits(dayNumber)} ایجاد و آماده انتشار شد.`);
  };

  const handlePaletteQuickAction = (action: PaletteQuickAction) => {
    if (action === 'print_callsheet') {
      triggerPrintSheet('callsheet');
    } else if (action === 'print_shotlist') {
      triggerPrintSheet('shotlist');
    } else if (action === 'print_equipment') {
      triggerPrintSheet('equipment');
    } else if (action === 'print_budget') {
      if (effectiveRole === 'L1') triggerPrintSheet('budget');
    } else if (action === 'print_tasks') {
      triggerPrintSheet('tasks');
    } else if (action === 'print_breakdown') {
      if (effectiveRole !== 'L4') triggerPrintSheet('breakdown');
    } else if (action === 'open_customizer') {
      setCustomizerOpen(true);
    } else if (action === 'open_voice_waste') {
      setVoiceModalOpen(true);
    } else if (action === 'open_copilot') {
      setCopilotOpen(true);
    }
  };

  const handleApplyBottleneckAction = async (item: AiBottleneckItem) => {
    if (!user) return;
    if (item.autoActionType === 'send_alert') {
      await dispatchNotification(
        user.uid,
        user.uid,
        {
          targetScope: 'all',
          targetDepartment: item.department,
          title: `هشدار گلوگاه هوشمند: ${item.title}`,
          body: item.recommendedAction,
          kind: 'bottleneck',
          severity: item.severity === 'critical' ? 'critical' : 'warning',
        },
        activeProjectId
      );
      showToast('اعلان هشدار گلوگاه به‌صورت آنی برای دپارتمان ارسال شد.');
      return;
    }

    const deptLead =
      crew.find((c) => c.department === item.department && (c.roleLevel === 'L2' || c.roleLevel === 'L1')) ??
      crew[0];

    await createTask(
      user.uid,
      user.uid,
      {
        title: item.autoTaskTitle || `رفع گلوگاه: ${item.title}`,
        description: `${item.recommendedAction}\nریشه: ${item.rootCause}`,
        phase: item.department === 'editing' ? 'post_production' : 'production',
        department: item.department,
        assigneeMemberId: deptLead?.memberId ?? 'crew_04',
        assigneeName: deptLead?.name ?? 'کامران شریفی',
        priority: item.severity === 'critical' ? 'critical' : 'high',
        dueDateIso: new Date().toISOString().slice(0, 10),
        stages: [
          { id: `st_${Date.now()}_1`, title: 'بررسی ریشه گلوگاه و تایید راهکار اصلاحی', done: false },
          { id: `st_${Date.now()}_2`, title: 'اجرای اقدام جبرانی در دپارتمان', done: false },
          { id: `st_${Date.now()}_3`, title: 'تایید رفع ریسک توسط L1', done: false },
        ],
      },
      activeProjectId
    );
    await dispatchNotification(
      user.uid,
      user.uid,
      {
        targetScope: 'L2',
        targetDepartment: item.department,
        title: `تسک اصلاحی هوشمند ایجاد شد`,
        body: item.autoTaskTitle || item.title,
        kind: 'bottleneck',
        severity: 'warning',
      },
      activeProjectId
    );
    showToast('تسک اصلاحی و اعلان مربوطه در پروژه ثبت شد.');
  };

  // Loading & Unauthenticated States
  if (!authReady || bootingWorkspace) {
    return (
      <div
        dir="rtl"
        className="min-h-screen studio-ambient-canvas text-ink flex flex-col items-center justify-center gap-4 p-6"
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          className="w-12 h-12 rounded-2xl bg-accent text-accent-ink flex items-center justify-center shadow-lg"
        >
          <Clapperboard className="w-6 h-6" />
        </motion.div>
        <p className="text-sm font-medium text-ink-secondary">
          {bootingWorkspace
            ? 'در حال راه‌اندازی فضای کار ۵۰ نفره «کلاکت» روی Firestore...'
            : 'در حال اتصال به سرور احراز هویت...'}
        </p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const handleEnterProject = (projectId: string) => {
    writeProjectSeenTimestamp(user.uid, projectId);
    handleSelectProject(projectId);
    setProjectSetupOpen(false);
    setNewlyCreatedProjectId(null);
    setActiveTab('overview');
    setWorkspaceView('project');
  };

  if (workspaceView === 'hub') {
    return (
      <>
        <ProjectHubView
          userUid={user.uid}
          userRole={actualRole}
          projects={projects}
          projectsLoaded={projectsLoaded}
          onEnterProject={handleEnterProject}
          onCreateProject={async (payload, withStarterTemplate) => {
            const newProjectId = await createProject(
              user.uid,
              actorName,
              payload,
              withStarterTemplate
            );
            writeProjectSeenTimestamp(user.uid, newProjectId);
            handleSelectProject(newProjectId);
            setNewlyCreatedProjectId(newProjectId);
            setProjectSetupOpen(true);
            setActiveTab('overview');
            setWorkspaceView('project');
            logAudit('project.create', 'project', newProjectId, `ایجاد پروژه جدید «${payload.title}»`, 'info');
            showToast(`پروژه «${payload.title}» ساخته شد — لطفاً عوامل و تنظیمات را تکمیل کنید.`);
          }}
          onUpdateProject={async (projectId, patch) => {
            await updateProject(projectId, patch);
            logAudit('project.update', 'project', projectId, `ویرایش مشخصات پروژه «${patch.title ?? projectId}»`, 'warning');
            showToast('تغییرات مشخصات پروژه ذخیره شد.');
          }}
          onDeleteProject={async (projectId) => {
            const target = projects.find((p) => p.projectId === projectId);
            await deleteProject(projectId);
            if (activeProjectId === projectId) {
              const fallback = projects.find((p) => p.projectId !== projectId)?.projectId ?? PROJECT_ID;
              handleSelectProject(fallback);
            }
            logAudit('project.delete', 'project', projectId, `حذف پروژه «${target?.title ?? projectId}»`, 'critical');
            showToast(`پروژه «${target?.title ?? projectId}» حذف شد.`);
          }}
          onSignOut={() => signOut(auth)}
        />
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.96 }}
              className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[140] px-4 py-2.5 rounded-xl bg-surface-elevated border border-line-strong shadow-[var(--cl-shadow-overlay)] text-xs font-medium text-ink flex items-center gap-2 whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4 text-accent-text shrink-0" />
              <span>{toast}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  const activeNavMeta = NAV_ITEMS.find((i) => i.id === activeTab);
  const activeGroupMeta = activeNavMeta
    ? NAV_GROUPS.find((g) => g.id === activeNavMeta.group)
    : undefined;
  const unreadCount = unreadNotifications.length;
  const sidebarWidth = prefs.sidebarCollapsed ? 78 : 276;
  const verifiedSenderRole: RoleLevel = actualRole === 'L1' ? effectiveRole : actualRole;

  return (
    <>
      <div dir="rtl" className="no-print min-h-screen studio-ambient-canvas text-ink flex">
        {/* Desktop Right Collapsible Sidebar (hidden in Focus Mode) */}
        <AnimatePresence initial={false}>
          {!prefs.focusMode && (
            <motion.aside
              initial={{ x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1, width: sidebarWidth }}
              exit={{ x: 40, opacity: 0, width: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="hidden lg:flex lg:flex-col lg:shrink-0 bg-surface border-l border-line h-screen sticky top-0 overflow-hidden z-20"
            >
              {/* Brand Lockup */}
              <div className="h-16 px-4 border-b border-line flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-accent text-accent-ink flex items-center justify-center shrink-0 shadow-sm">
                    <Clapperboard className="w-5 h-5" />
                  </div>
                  {!prefs.sidebarCollapsed && (
                    <span className="text-lg font-bold tracking-tight text-ink font-display whitespace-nowrap truncate">
                      کلاکت
                    </span>
                  )}
                </div>

                {!prefs.sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    title="جمع‌کردن نوار کناری"
                    className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer shrink-0"
                  >
                    <PanelRightClose className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Back to Projects Hub + L1 Admin Setup + Active Project Role Context Card */}
              <div className="px-3 pt-3 pb-2 border-b border-line shrink-0 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setProjectSetupOpen(false);
                    setWorkspaceView('hub');
                  }}
                  title="بازگشت به فهرست همه پروژه‌ها"
                  className={`w-full h-9 px-2.5 rounded-xl border border-line bg-surface-elevated/70 hover:bg-surface-hover text-xs font-medium text-ink-secondary hover:text-ink flex items-center gap-2 transition-colors cursor-pointer ${
                    prefs.sidebarCollapsed ? 'justify-center px-0' : ''
                  }`}
                >
                  <FolderKanban className="w-4 h-4 text-accent-text shrink-0" />
                  {!prefs.sidebarCollapsed && <span className="truncate">همه پروژه‌ها</span>}
                </button>
                {effectiveRole === 'L1' && (
                  <button
                    type="button"
                    onClick={() => setProjectSetupOpen(true)}
                    title="تنظیمات پروژه، عوامل و دسترسی‌ها"
                    className={`w-full h-9 px-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                      prefs.sidebarCollapsed ? 'justify-center px-0' : ''
                    } ${
                      projectSetupOpen
                        ? 'bg-accent text-accent-ink border-accent font-semibold'
                        : 'border-line bg-surface hover:bg-surface-hover text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    {!prefs.sidebarCollapsed && <span className="truncate">تنظیمات و عوامل</span>}
                  </button>
                )}
                {!prefs.sidebarCollapsed && (
                  <div className="rounded-xl bg-surface-inset border border-line p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-accent-text tabular-nums-mono">
                        سطح {effectiveRole} · {effectiveJobTitle}
                      </span>
                      <span className="text-ink-muted tabular-nums-mono shrink-0">
                        {toPersianDigits(allowedNavItems.length)}/{toPersianDigits(NAV_ITEMS.length)} بخش
                      </span>
                    </div>
                    <div className="text-[11px] text-ink-secondary truncate">
                      {DEPARTMENT_LABELS[effectiveDept]}
                      <span aria-hidden="true" className="mx-1 text-ink-muted">·</span>
                      <span className="text-ink-muted">{roleSourceLabel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRoleMatrixOpen(true)}
                      className="pt-0.5 text-[11px] text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Shield className="w-3 h-3 shrink-0" />
                      <span>مقایسه دسترسی سطوح در این پروژه</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Grouped Collapsible Navigation Links with Spring layoutId Indicator */}
              <nav className="flex-1 p-2.5 space-y-2 overflow-y-auto">
                {groupedNav.map((group) => {
                  const isCollapsed = !prefs.sidebarCollapsed && Boolean(collapsedGroups[group.id]);
                  const hasActiveItem = group.items.some((i) => i.id === activeTab);
                  return (
                    <div key={group.id} className="space-y-0.5">
                      {!prefs.sidebarCollapsed && (
                        <button
                          type="button"
                          onClick={() => toggleGroupCollapsed(group.id)}
                          className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[11px] font-semibold transition-colors cursor-pointer select-none ${
                            hasActiveItem
                              ? 'text-ink'
                              : 'text-ink-muted hover:text-ink-secondary hover:bg-surface-hover/50'
                          }`}
                        >
                          <span className="truncate">{group.label}</span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-normal tabular-nums-mono text-ink-muted">
                              {toPersianDigits(group.items.length)}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                isCollapsed ? 'rotate-90' : ''
                              }`}
                            />
                          </span>
                        </button>
                      )}
                      {!isCollapsed &&
                        group.items.map((item) => {
                          const Icon = NAV_ICON_MAP[item.iconKey];
                          const active = !projectSetupOpen && activeTab === item.id;
                          const accessDetail = item.roleAccess[effectiveRole];
                          const showMsgCount = item.id === 'messaging' && messages.length > 0;
                          const showCrewCount = item.id === 'crew' && crew.length > 0;
                          const subtleHint = showMsgCount
                            ? toPersianDigits(messages.length)
                            : showCrewCount
                              ? toPersianDigits(crew.length)
                              : accessDetail?.mode === 'view'
                                ? 'مشاهده'
                                : accessDetail?.mode === 'personal'
                                  ? 'شخصی'
                                  : null;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              title={
                                prefs.sidebarCollapsed
                                  ? `${item.label} — ${accessDetail?.note ?? item.shortDesc}`
                                  : accessDetail?.note ?? item.shortDesc
                              }
                              onClick={() => {
                                setProjectSetupOpen(false);
                                setActiveTab(item.id);
                              }}
                              className={`relative w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                                prefs.sidebarCollapsed ? 'justify-center px-0' : ''
                              } ${
                                active
                                  ? 'text-accent-ink font-semibold'
                                  : 'text-ink-secondary hover:text-ink hover:bg-surface-hover'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="activeNavRail"
                                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                  className="absolute inset-0 rounded-xl bg-accent shadow-sm"
                                />
                              )}
                              <Icon className="w-4 h-4 shrink-0 relative z-10" />
                              {!prefs.sidebarCollapsed && (
                                <span className="truncate relative z-10 flex-1 text-right">
                                  {item.label}
                                </span>
                              )}
                              {!prefs.sidebarCollapsed && subtleHint && (
                                <span
                                  className={`relative z-10 text-[10px] tabular-nums-mono shrink-0 ${
                                    active ? 'text-accent-ink/85' : 'text-ink-muted'
                                  }`}
                                >
                                  {subtleHint}
                                </span>
                              )}
                            </button>
                          );
                        })}
                    </div>
                  );
                })}
              </nav>

              {/* L1 Admin Role Simulator */}
              {actualRole === 'L1' && !prefs.sidebarCollapsed && (
                <div className="p-3 border-t border-line bg-surface-inset space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-accent-text">
                      <Shield className="w-3.5 h-3.5 shrink-0" />
                      شبیه‌ساز نمای نقش‌ها
                    </span>
                    {isSimulatingRole && (
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewPresetId('L1_admin');
                          showToast('بازگشت به نمای کامل مدیر کل (L1).');
                        }}
                        className="text-ink-secondary hover:text-accent-text cursor-pointer"
                      >
                        بازگشت به L1
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="تغییر نقش پیش‌نمایش"
                    value={previewPresetId}
                    onChange={(e) => {
                      setPreviewPresetId(e.target.value);
                      showToast('نمای سطح دسترسی در این پروژه تغییر یافت.');
                    }}
                    className="w-full h-9 px-2.5 rounded-lg studio-input text-xs cursor-pointer"
                  >
                    {ROLE_PREVIEW_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* User Footer */}
              <div className="p-3 border-t border-line flex items-center justify-between gap-2 shrink-0">
                {prefs.sidebarCollapsed ? (
                  <div className="w-full flex flex-col items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setRoleMatrixOpen(true)}
                      title="مقایسه دسترسی سطوح در این پروژه"
                      className="w-full h-9 rounded-lg text-accent-text hover:bg-surface-hover flex items-center justify-center cursor-pointer"
                    >
                      <Shield className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleSidebar}
                      title="باز کردن نوار کناری"
                      className="w-full h-9 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-hover flex items-center justify-center cursor-pointer"
                    >
                      <PanelRightOpen className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-accent-soft border border-accent-border text-accent-text text-xs font-bold flex items-center justify-center shrink-0">
                        {actorName.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink truncate">{actorName}</div>
                        <div className="text-[11px] text-ink-muted truncate">
                          {activeProject?.title ?? 'کلاکت'}
                          <span aria-hidden="true" className="mx-1">·</span>
                          <span className="text-accent-text tabular-nums-mono font-medium">
                            {effectiveRole}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => signOut(auth)}
                      title="خروج از حساب"
                      className="p-2 rounded-lg text-ink-muted hover:text-red-500 hover:bg-surface-hover cursor-pointer shrink-0 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                className="w-72 bg-surface border-l border-line h-full flex flex-col p-4 space-y-4 shadow-[var(--cl-shadow-overlay)] z-10"
              >
                <div className="flex items-center justify-between pb-3 border-b border-line">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-accent text-accent-ink flex items-center justify-center">
                      <Clapperboard className="w-4 h-4" />
                    </div>
                    <span className="text-base font-bold text-ink font-display">کلاکت</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    className="p-1.5 rounded-lg text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setProjectSetupOpen(false);
                    setWorkspaceView('hub');
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-line bg-surface-elevated hover:bg-surface-hover text-xs font-semibold text-ink flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <FolderKanban className="w-4 h-4 text-accent-text shrink-0" />
                  <span>همه پروژه‌ها</span>
                </button>
                {effectiveRole === 'L1' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setProjectSetupOpen(true);
                    }}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                      projectSetupOpen
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'border-line bg-surface hover:bg-surface-hover text-ink'
                    }`}
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>تنظیمات و عوامل</span>
                  </button>
                )}

                <div className="rounded-xl bg-surface-inset border border-line p-2.5 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-accent-text tabular-nums-mono">
                      سطح {effectiveRole} · {effectiveJobTitle}
                    </span>
                    <span className="text-ink-muted tabular-nums-mono">
                      {toPersianDigits(allowedNavItems.length)}/{toPersianDigits(NAV_ITEMS.length)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setRoleMatrixOpen(true);
                    }}
                    className="text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Shield className="w-3 h-3 shrink-0" />
                    <span>مقایسه دسترسی سطوح</span>
                  </button>
                </div>

                <nav className="flex-1 space-y-3 overflow-y-auto">
                  {groupedNav.map((group) => (
                    <div key={group.id} className="space-y-1">
                      <div className="px-3 text-[11px] text-ink-muted font-semibold flex items-center justify-between">
                        <span>{group.label}</span>
                        <span className="tabular-nums-mono font-normal">{toPersianDigits(group.items.length)}</span>
                      </div>
                      {group.items.map((item) => {
                        const Icon = NAV_ICON_MAP[item.iconKey];
                        const active = !projectSetupOpen && activeTab === item.id;
                        const accessDetail = item.roleAccess[effectiveRole];
                        const modeHint =
                          accessDetail?.mode === 'view'
                            ? 'مشاهده'
                            : accessDetail?.mode === 'personal'
                              ? 'شخصی'
                              : null;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setProjectSetupOpen(false);
                              setActiveTab(item.id);
                              setMobileNavOpen(false);
                            }}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 cursor-pointer transition-colors ${
                              active
                                ? 'bg-accent text-accent-ink font-semibold'
                                : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="flex-1 text-right truncate">{item.label}</span>
                            {modeHint && (
                              <span
                                className={`text-[10px] shrink-0 ${
                                  active ? 'text-accent-ink/85' : 'text-ink-muted'
                                }`}
                              >
                                {modeHint}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </nav>

                {actualRole === 'L1' && (
                  <div className="pt-3 border-t border-line space-y-1.5">
                    <span className="text-[11px] text-accent-text font-medium">شبیه‌ساز نمای نقش‌ها:</span>
                    <select
                      value={previewPresetId}
                      onChange={(e) => setPreviewPresetId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg studio-input text-xs"
                    >
                      {ROLE_PREVIEW_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="pt-2 border-t border-line flex items-center justify-between">
                  <span className="text-xs font-medium text-ink truncate">{actorName}</span>
                  <button
                    type="button"
                    onClick={() => signOut(auth)}
                    className="text-xs text-red-500 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    خروج
                  </button>
                </div>
              </motion.div>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 bg-black/55 backdrop-blur-[2px]"
                onClick={() => setMobileNavOpen(false)}
              />
            </div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Clean 3-Zone Top Bar */}
          <header className="h-12 md:h-16 px-3 lg:px-8 border-b border-line studio-glass sticky top-0 z-30 flex items-center justify-between gap-2 md:gap-4">
            {/* Zone 1: Menu / Focus Restore + Multi-Project Switcher + Breadcrumb */}
            <div className="flex items-center gap-2 md:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="منو"
                className="lg:hidden p-1.5 rounded-lg text-ink-secondary hover:bg-surface-hover cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>

              {prefs.focusMode && (
                <button
                  type="button"
                  onClick={toggleFocusMode}
                  title="خروج از حالت تمرکز (Shift+F)"
                  className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-accent-soft border border-accent-border text-accent-text text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>خروج از تمرکز</span>
                </button>
              )}

              <ProjectSwitcher
                projects={projects}
                activeProjectId={activeProjectId}
                roleLevel={effectiveRole}
                onSelectProject={handleSelectProject}
                onOpenHub={() => setWorkspaceView('hub')}
                onCreateProject={async (payload, withStarterTemplate) => {
                  const newProjectId = await createProject(
                    user.uid,
                    actorName,
                    payload,
                    withStarterTemplate
                  );
                  writeProjectSeenTimestamp(user.uid, newProjectId);
                  handleSelectProject(newProjectId);
                  setNewlyCreatedProjectId(newProjectId);
                  setProjectSetupOpen(true);
                  setActiveTab('overview');
                  logAudit('project.create', 'project', newProjectId, `ایجاد پروژه جدید «${payload.title}»`, 'info');
                  showToast(`پروژه «${payload.title}» ساخته شد — لطفاً عوامل و تنظیمات را تکمیل کنید.`);
                }}
                onUpdateProject={async (projectId, patch) => {
                  await updateProject(projectId, patch);
                  logAudit('project.update', 'project', projectId, `ویرایش مشخصات پروژه «${patch.title ?? projectId}»`, 'warning');
                  showToast('تغییرات مشخصات پروژه ذخیره شد.');
                }}
                onDeleteProject={async (projectId) => {
                  const target = projects.find((p) => p.projectId === projectId);
                  await deleteProject(projectId);
                  if (activeProjectId === projectId) {
                    const fallback = projects.find((p) => p.projectId !== projectId)?.projectId ?? PROJECT_ID;
                    handleSelectProject(fallback);
                  }
                  logAudit('project.delete', 'project', projectId, `حذف پروژه «${target?.title ?? projectId}»`, 'critical');
                  showToast(`پروژه «${target?.title ?? projectId}» حذف شد.`);
                }}
              />

              <div className="hidden xl:flex items-center gap-2 text-xs text-ink-muted truncate">
                {activeGroupMeta && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="whitespace-nowrap">{activeGroupMeta.shortLabel}</span>
                  </>
                )}
                <span aria-hidden="true">/</span>
                <span className="text-ink font-semibold truncate">{activeNavMeta?.label}</span>
              </div>
            </div>

            {/* Zone 2: Quiet Jalali Date & Project Role Trigger */}
            <div className="hidden md:flex items-center gap-2.5 text-xs text-ink-secondary whitespace-nowrap">
              <span>{formatJalaliDate(new Date(), 'long')}</span>
              <span aria-hidden="true" className="text-ink-muted">·</span>
              <button
                type="button"
                onClick={() => setRoleMatrixOpen(true)}
                title="مشاهده و مقایسه سطح دسترسی‌ها در این پروژه"
                className="text-accent-text hover:underline tabular-nums-mono font-semibold cursor-pointer inline-flex items-center gap-1"
              >
                <span>{effectiveRole}</span>
                <span aria-hidden="true">·</span>
                <span>{ROLE_LABELS[effectiveRole].title}</span>
              </button>
            </div>

            {/* Zone 3: Command Palette + PWA Install + Focus Toggle + Customizer + Notifications */}
            <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                title="جست‌وجوی سراسری (Ctrl+K)"
                className="h-8 md:h-9 px-2.5 md:px-3 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5 text-accent-text" />
                <span className="hidden sm:inline">جست‌وجو</span>
                <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-surface-inset border border-line text-[10px] font-mono text-ink-muted">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setVoiceModalOpen(true)}
                title="ثبت سریع دیتای پرت صوتی سرصحنه"
                className="relative h-8 md:h-9 px-2.5 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5 text-rose-400" />
                <span className="hidden xl:inline">پرت صوتی</span>
                {pendingOfflineCount > 0 && (
                  <span className="rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-black text-slate-950 tabular-nums-mono">
                    {toPersianDigits(pendingOfflineCount)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCopilotOpen(true)}
                title="دستیار هوشمند کارگردان (Director Copilot)"
                className="h-8 md:h-9 px-2.5 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-3.5 h-3.5 text-accent-text" />
                <span className="hidden xl:inline">کوپایلت</span>
              </button>

              <PWAInstallButton />

              {!prefs.focusMode && (
                <button
                  type="button"
                  onClick={toggleFocusMode}
                  title="حالت تمرکز تمام‌صفحه (Shift+F)"
                  className="hidden lg:inline-flex h-9 w-9 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-ink-secondary hover:text-ink items-center justify-center transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setCustomizerOpen(true)}
                title="شخصی‌سازی ظاهر و چیدمان"
                className="h-8 md:h-9 px-2.5 md:px-3 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs text-ink-secondary hover:text-ink inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-accent-text" />
                <span className="hidden sm:inline">شخصی‌سازی</span>
              </button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setNotifOpen(true)}
                className="relative h-8 md:h-9 px-2.5 md:px-3 rounded-xl bg-surface-elevated hover:bg-surface-hover border border-line text-xs text-ink inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-4 h-4 text-accent-text" />
                <span className="hidden sm:inline">اعلان‌ها</span>
                {unreadCount > 0 && (
                  <span className="tabular-nums-mono font-bold text-accent-text">
                    ({toPersianDigits(unreadCount)})
                  </span>
                )}
              </motion.button>
            </div>
          </header>

          {/* Animated Main Viewport wrapped in ErrorBoundary */}
          <main
            className={`flex-1 p-3 pb-16 md:p-4 lg:p-8 w-full mx-auto transition-all duration-200 ${
              prefs.focusMode ? 'max-w-[1640px]' : 'max-w-[1440px]'
            }`}
          >
            <ErrorBoundary>
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeProjectId}_${projectSetupOpen ? 'setup' : activeTab}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.19, ease: [0.16, 1, 0.3, 1] }}
                >
                  {projectSetupOpen && effectiveRole === 'L1' && activeProject ? (
                    <ProjectAdminSetupView
                      project={activeProject}
                      isNewProject={newlyCreatedProjectId === activeProject.projectId}
                      users={users}
                      crew={crew}
                      scenes={scenes}
                      locations={locations}
                      callSheets={callSheets}
                      budgetItems={budgetItems}
                      onUpdateProject={async (projectId, patch) => {
                        await updateProject(projectId, patch);
                        logAudit(
                          'project.update',
                          'project',
                          projectId,
                          `ویرایش مشخصات پروژه «${patch.title ?? projectId}»`,
                          'warning'
                        );
                      }}
                      onCreateCrewMember={async (payload) => {
                        await createCrewMember(user.uid, activeProjectId, payload);
                        logAudit(
                          'crew.create',
                          'crewMember',
                          activeProjectId,
                          `افزودن عضو «${payload.name}» (${payload.jobTitle} · ${payload.roleLevel})`,
                          'info'
                        );
                      }}
                      onUpdateCrewMember={async (memberId, patch) => {
                        await updateCrewMemberStatusOrRole(memberId, patch);
                        showToast('تغییرات عضو تیم ذخیره شد.');
                      }}
                      onDeleteCrewMember={async (memberId) => {
                        const target = crew.find((c) => c.memberId === memberId);
                        await deleteCrewMember(memberId);
                        showToast(`عضو تیم «${target?.name ?? ''}» حذف شد.`);
                      }}
                      onCreateScene={async (payload) => {
                        const activePhase =
                          activeProject.status === 'post_production'
                            ? 'post_production'
                            : activeProject.status === 'pre_production'
                              ? 'pre_production'
                              : 'production';
                        await createScheduleScene(
                          user.uid,
                          {
                            sceneNumber: payload.sceneNumber,
                            title: payload.title,
                            intExt: payload.intExt,
                            dayNight: payload.dayNight,
                            eighths: 8,
                            shootDay: payload.shootDay,
                            shootDateIso:
                              activeProject.startDateIso || new Date().toISOString().slice(0, 10),
                            phase: activePhase,
                            location: payload.location,
                            department: 'cinematography',
                            status: 'scheduled',
                            conflictNote: '',
                          },
                          activeProjectId
                        );
                      }}
                      onCreateLocation={async (payload) => {
                        await createLocation(user.uid, activeProjectId, {
                          name: payload.name,
                          address: payload.address,
                          permitStatus: 'pending',
                          dailyFeeToman: 0,
                          powerSpecs: '',
                          parkingNotes: '',
                          soundNotes: '',
                          contactName: payload.contactName,
                        });
                      }}
                      onEnterWorkspace={() => {
                        setProjectSetupOpen(false);
                        setNewlyCreatedProjectId(null);
                        setActiveTab('overview');
                      }}
                      onNavigateModule={(tab) => {
                        setProjectSetupOpen(false);
                        setActiveTab(tab as TabId);
                      }}
                      onOpenHub={() => {
                        setProjectSetupOpen(false);
                        setWorkspaceView('hub');
                      }}
                      onNotify={showToast}
                    />
                  ) : (
                    <>
                  {activeTab === 'overview' && (
                    <RoleHomeView
                      project={activeProject}
                      effectiveRole={effectiveRole}
                      effectiveDept={effectiveDept}
                      effectiveJobTitle={effectiveJobTitle}
                      currentMemberId={activePreset.memberId}
                      scenes={scenes}
                      locations={locations}
                      callSheet={activeCallSheet}
                      callSheets={callSheets}
                      rsvps={rsvps}
                      dailyReports={dailyReports}
                      tasks={tasks}
                      budgetItems={budgetItems}
                      crew={crew}
                      messages={messages}
                      voiceWasteTasks={voiceWasteTasks}
                      onNavigate={(tab) => {
                        setProjectSetupOpen(false);
                        setActiveTab(tab as TabId);
                      }}
                      onOpenProjectSetup={() => setProjectSetupOpen(true)}
                      onOpenVoiceWaste={() => setVoiceModalOpen(true)}
                      onToggleRsvp={async (memberId, nextConfirmed) => {
                        if (!activeCallSheet) return;
                        await confirmCallSheetRsvp(
                          activeCallSheet.callSheetId,
                          memberId,
                          user.uid,
                          nextConfirmed
                        );
                        showToast(nextConfirmed ? 'تایید حضور در آفیش ثبت شد.' : 'وضعیت تایید لغو شد.');
                      }}
                      onToggleStage={handleToggleStage}
                    />
                  )}

                  {activeTab === 'breakdown' && effectiveRole !== 'L4' && (
                    <ScriptBreakdownView
                      roleLevel={effectiveRole}
                      userName={actorName}
                      scenes={scenes}
                      breakdowns={scriptBreakdowns}
                      onSaveBreakdown={async (payload) => {
                        await upsertScriptBreakdown(user.uid, activeProjectId, payload);
                        showToast(`تجزیه سکانس ${payload.sceneNumber} ذخیره شد.`);
                      }}
                      onRunAiBreakdown={handleRunAiBreakdown}
                      onAiImportFullScript={handleAiImportFullScript}
                      onConfirmBatchImport={async (importedScenes) => {
                        const maxDay = scenes.reduce((acc, s) => Math.max(acc, s.shootDay), 0);
                        const count = await batchImportScriptScenes(
                          user.uid,
                          activeProjectId,
                          actorName,
                          importedScenes,
                          maxDay + 1,
                          new Date().toISOString().slice(0, 10)
                        );
                        showToast(
                          `${toPersianDigits(count)} سکانس به Stripboard، Breakdown و جدول DOOD اضافه شد.`
                        );
                      }}
                      onDispatchElementAlert={async (sceneNumber, summaryText) => {
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            targetScope: 'all',
                            targetDepartment: 'all',
                            title: `چک‌لیست عناصر سکانس ${toPersianDigits(sceneNumber)}`,
                            body: summaryText,
                            kind: 'task',
                            severity: 'info',
                          },
                          activeProjectId
                        );
                        showToast('اعلان چک‌لیست عناصر برای دپارتمان‌ها ارسال شد.');
                      }}
                      onPrintBreakdown={() => triggerPrintSheet('breakdown')}
                    />
                  )}

                  {activeTab === 'dood' && (
                    <DoodMatrixView
                      roleLevel={effectiveRole}
                      scenes={scenes}
                      breakdowns={scriptBreakdowns}
                      onPrintDood={() => triggerPrintSheet('dood')}
                    />
                  )}

                  {activeTab === 'storyboard' && (
                    <StoryboardStudioView
                      effectiveRole={effectiveRole}
                      scenes={scenes}
                      shots={storyboardShots}
                      lookbookAssets={lookbookAssets}
                      onPrintShotlist={() => triggerPrintSheet('shotlist')}
                      onCreateShot={async (payload) => {
                        const newId = await createStoryboardShot(user.uid, payload, activeProjectId);
                        showToast(`پلان ${payload.shotNumber} به استوری‌برد اضافه و ذخیره شد.`);
                        return newId;
                      }}
                      onUpdateShot={async (shotId, patch) => {
                        await updateStoryboardShot(shotId, patch);
                        showToast('تغییرات میزانسن و لنز پلان در پایگاه‌داده ذخیره شد.');
                      }}
                      onDeleteShot={async (shotId) => {
                        await deleteStoryboardShot(shotId);
                        showToast('پلان از استوری‌برد حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'lookbook' && (
                    <LookbookLockerView
                      effectiveRole={effectiveRole}
                      assets={lookbookAssets}
                      onCreateAsset={async (payload) => {
                        await createLookbookAsset(user.uid, activeProjectId, payload);
                        showToast(`مرجع بصری «${payload.title}» در لوک‌بوک ثبت شد.`);
                      }}
                      onUpdateAsset={async (assetId, patch) => {
                        await updateLookbookAsset(assetId, patch);
                        showToast('مرجع لوک‌بوک به‌روزرسانی شد.');
                      }}
                      onDeleteAsset={async (assetId) => {
                        await deleteLookbookAsset(assetId);
                        showToast('مرجع لوک‌بوک حذف شد.');
                      }}
                      onNotify={showToast}
                    />
                  )}

                  {activeTab === 'locations' && (
                    <LocationsScoutingView
                      effectiveRole={effectiveRole}
                      locations={locations}
                      scenes={scenes}
                      packages={deptPackages}
                      availabilities={availabilities}
                      extras={extras}
                      onCreateLocation={async (payload) => {
                        await createLocation(user.uid, activeProjectId, payload);
                        showToast(`لوکیشن «${payload.name}» ثبت شد.`);
                      }}
                      onUpdateLocation={async (locationId, patch) => {
                        await updateLocation(locationId, patch);
                        showToast('اطلاعات لوکیشن به‌روزرسانی شد.');
                      }}
                      onDeleteLocation={async (locationId) => {
                        await deleteLocation(locationId);
                        showToast('لوکیشن از فهرست حذف شد.');
                      }}
                      onJumpToCallSheet={() => setActiveTab('callsheet')}
                      onCreatePackage={async (payload) => {
                        await createDepartmentPackage(user.uid, activeProjectId, payload);
                        showToast(`پکیج «${payload.title}» ثبت شد.`);
                      }}
                      onUpdatePackage={async (packageId, patch) => {
                        await updateDepartmentPackage(packageId, patch);
                        showToast('وضعیت پکیج دپارتمان به‌روزرسانی شد.');
                      }}
                      onDeletePackage={async (packageId) => {
                        await deleteDepartmentPackage(packageId);
                        showToast('پکیج از فهرست حذف شد.');
                      }}
                      onCreateAvailability={async (payload) => {
                        await createAvailabilityBlock(user.uid, activeProjectId, payload);
                        showToast(`محدودیت تقویمی «${payload.entityName}» ثبت شد.`);
                      }}
                      onUpdateAvailability={async (blockId, patch) => {
                        await updateAvailabilityBlock(blockId, patch);
                        showToast('وضعیت تقویم محدودیت به‌روزرسانی شد.');
                      }}
                      onDeleteAvailability={async (blockId) => {
                        await deleteAvailabilityBlock(blockId);
                        showToast('محدودیت تقویمی حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'schedule' && (
                    <StripboardTimelineView
                      effectiveRole={effectiveRole}
                      scenes={scenes}
                      callSheet={activeCallSheet}
                      callSheets={callSheets}
                      locations={locations}
                      availabilities={availabilities}
                      extras={extras}
                      onCreateScene={async (payload) => {
                        await createScheduleScene(user.uid, payload, activeProjectId);
                        showToast(`سکانس ${payload.sceneNumber} به Stripboard اضافه شد.`);
                      }}
                      onUpdateScene={handleUpdateScene}
                      onDeleteScene={async (sceneId) => {
                        const target = scenes.find((s) => s.sceneId === sceneId);
                        await deleteScheduleScene(sceneId);
                        logAudit(
                          'scene.delete',
                          'scheduleScene',
                          sceneId,
                          `حذف سکانس ${target?.sceneNumber ?? sceneId} از Stripboard`,
                          'warning'
                        );
                        showToast(`سکانس ${target?.sceneNumber ?? ''} از Stripboard حذف شد.`);
                      }}
                      onSyncToCallSheet={handleSyncToCallSheet}
                      onCreateCallSheetForDay={handleCreateCallSheetForDay}
                      onSendDeptPing={async (dept, message) => {
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            targetScope: 'all',
                            targetDepartment: dept,
                            title: `دستور فوری دستیار اول کارگردان (1st AD)`,
                            body: message,
                            kind: 'callsheet',
                            severity: 'warning',
                          },
                          activeProjectId
                        );
                        showToast('پینگ فوری برای دپارتمان هدف ارسال شد.');
                      }}
                    />
                  )}

                  {activeTab === 'director' && (
                    <DirectorMonitorView
                      scenes={scenes}
                      shots={storyboardShots}
                      takes={continuityTakes}
                      lookbookAssets={lookbookAssets}
                      onOpenVoiceWaste={() => setVoiceModalOpen(true)}
                      onOpenCopilot={() => setCopilotOpen(true)}
                      onNavigate={(tab) => setActiveTab(tab as TabId)}
                    />
                  )}

                  {activeTab === 'callsheet' && (
                    <CallSheetView
                      effectiveRole={effectiveRole}
                      currentMemberId={activePreset.memberId}
                      callSheet={activeCallSheet}
                      callSheets={callSheets}
                      selectedCallSheetId={activeCallSheet?.callSheetId}
                      onSelectCallSheet={(id) => setSelectedCallSheetId(id)}
                      rsvps={rsvps}
                      scenes={scenes}
                      locations={locations}
                      lookbookAssets={lookbookAssets}
                      shots={storyboardShots}
                      voiceWasteTasks={voiceWasteTasks}
                      onPrintCallSheet={() => triggerPrintSheet('callsheet')}
                      onCreateCallSheet={async (payload) => {
                        const newId = await createCallSheet(
                          user.uid,
                          activeProjectId,
                          payload,
                          crew
                        );
                        setSelectedCallSheetId(newId);
                        showToast(`کال‌شیت روز ${toPersianDigits(payload.shootDay)} ایجاد شد.`);
                        return newId;
                      }}
                      onAiGenerateDraft={handleAiGenerateCallSheetDraft}
                      onToggleRsvp={async (memberId, nextConfirmed) => {
                        if (!activeCallSheet) return;
                        await confirmCallSheetRsvp(
                          activeCallSheet.callSheetId,
                          memberId,
                          user.uid,
                          nextConfirmed
                        );
                        showToast(nextConfirmed ? 'تایید حضور در آفیش ثبت شد.' : 'وضعیت تایید لغو شد.');
                      }}
                      onNudgePending={async (pendingNames) => {
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            targetScope: 'all',
                            targetDepartment: 'all',
                            title: `یادآور فوری تایید آفیش روز ${toPersianDigits(activeCallSheet?.shootDay ?? 12)}`,
                            body: `لطفاً ${toPersianDigits(pendingNames.length)} عضو تاییدنشده (از جمله ${pendingNames.slice(0, 3).join('، ')}) فوراً دریافت کال‌شیت را تایید کنند.`,
                            kind: 'callsheet',
                            severity: 'warning',
                          },
                          activeProjectId
                        );
                        showToast(`یادآور آنی برای ${toPersianDigits(pendingNames.length)} نفر ارسال شد.`);
                      }}
                      onPublishUpdate={async (patch) => {
                        if (!activeCallSheet) return;
                        await syncCallSheetFromScenes(activeCallSheet, activeCallSheet.sceneIds, {
                          ...patch,
                          published: true,
                        });
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            targetScope: 'all',
                            targetDepartment: 'all',
                            title: `به‌روزرسانی کال‌شیت روز ${toPersianDigits(activeCallSheet.shootDay)}`,
                            body: `ساعت آفیش عمومی: ${patch.generalCallTime} · ${patch.weatherSummary}`,
                            kind: 'callsheet',
                            severity: 'warning',
                          },
                          activeProjectId
                        );

                        // Fire enabled callsheet_published automation rules
                        const csRules = automationRules.filter(
                          (r) => r.enabled && r.triggerEvent === 'callsheet_published'
                        );
                        for (const rule of csRules) {
                          await incrementAutomationRuleRuns(rule.ruleId, rule.runsCount + 1);
                          await dispatchNotification(
                            user.uid,
                            user.uid,
                            {
                              targetScope: 'all',
                              targetDepartment: rule.targetDepartment,
                              title: `اتومیشن انتشار کال‌شیت: ${rule.name}`,
                              body: `${rule.actionSummary} (روز ${toPersianDigits(activeCallSheet.shootDay)} · ساعت آفیش ${patch.generalCallTime})`,
                              kind: 'automation',
                              severity: 'info',
                            },
                            activeProjectId
                          );
                        }

                        logAudit(
                          'callsheet.publish',
                          'callSheet',
                          activeCallSheet.callSheetId,
                          `انتشار رسمی کال‌شیت روز ${toPersianDigits(activeCallSheet.shootDay)} (آفیش ${patch.generalCallTime})${csRules.length > 0 ? ` + اجرای ${toPersianDigits(csRules.length)} قانون اتومیشن` : ''}`,
                          'warning'
                        );
                        showToast(
                          csRules.length > 0
                            ? `کال‌شیت منتشر و ${toPersianDigits(csRules.length)} قانون اتومیشن اجرا شد.`
                            : 'تغییرات کال‌شیت منتشر و به کل تیم اطلاع‌رسانی شد.'
                        );
                      }}
                      onUpdateVoiceStatus={async (wasteId, status) => {
                        await updateVoiceWasteTaskStatus(wasteId, status);
                        showToast('وضعیت گزارش صوتی به‌روزرسانی شد.');
                      }}
                      onSendQuickPing={async (dept, message) => {
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            targetScope: 'all',
                            targetDepartment: dept,
                            title: `پیام سریع سرصحنه (${actorName})`,
                            body: message,
                            kind: 'callsheet',
                            severity: 'info',
                          },
                          activeProjectId
                        );
                        showToast('پیام سریع سرصحنه ارسال شد.');
                      }}
                      onOpenVoiceWaste={() => setVoiceModalOpen(true)}
                      userName={actorName}
                      actorScriptNotes={actorScriptNotes}
                      onSaveActorNote={async (noteId, payload) => {
                        await upsertActorScriptNote(
                          user.uid,
                          activeProjectId,
                          payload,
                          noteId ?? undefined
                        );
                        showToast(`یادداشت احساسی سکانس ${payload.sceneNumber} در Firestore ذخیره شد.`);
                      }}
                      onDeleteActorNote={async (noteId) => {
                        await deleteActorScriptNote(noteId);
                        showToast('یادداشت شخصی بازیگر حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'continuity' && (
                    <ContinuitySlateView
                      roleLevel={effectiveRole}
                      userName={actorName}
                      scenes={scenes}
                      storyboardShots={storyboardShots}
                      takes={continuityTakes}
                      scriptBreakdowns={scriptBreakdowns}
                      onUpdateLinedCoverage={async (breakdownId, linedCoverage) => {
                        await updateScriptBreakdownLinedCoverage(breakdownId, linedCoverage, actorName);
                        showToast('خط‌کشی پوشش پلان‌های فیلم‌نامه ذخیره شد.');
                      }}
                      onCreateTake={async (payload) => {
                        await createContinuityTake(user.uid, activeProjectId, payload);
                        showToast(`برداشت ${toPersianDigits(payload.takeNumber)} روی کلاکت ثبت شد.`);
                      }}
                      onToggleCircleTake={async (take) => {
                        await updateContinuityTake(take.takeId, {
                          isCircleTake: !take.isCircleTake,
                        });
                        showToast(
                          !take.isCircleTake
                            ? 'برداشت به‌عنوان Circle Take علامت‌گذاری شد.'
                            : 'نشان Circle Take برداشته شد.'
                        );
                      }}
                      onDeleteTake={async (takeId) => {
                        await deleteContinuityTake(takeId);
                        showToast('برداشت از لاگ منشی صحنه حذف شد.');
                      }}
                      onSyncToDpr={async (
                        shootDay,
                        dateIso,
                        plannedEighths,
                        shotEighths,
                        plannedSetups,
                        completedSetups,
                        notes
                      ) => {
                        await createDailyReport(
                          user.uid,
                          {
                            shootDay,
                            dateIso,
                            plannedEighths,
                            shotEighths,
                            plannedSetups,
                            completedSetups,
                            wrapTime: '۲۳:۱۵',
                            delayMinutes: 0,
                            delayReason: '',
                            sceneNotes: notes,
                            authorName: `${actorName} (تجمیع منشی صحنه)`,
                          },
                          activeProjectId
                        );
                        showToast(`گزارش DPR روز ${toPersianDigits(shootDay)} از لاگ کلاکت ساخته شد.`);
                      }}
                      onPrintContinuity={(day) => triggerPrintSheet('continuity', day)}
                    />
                  )}

                  {activeTab === 'extras' && effectiveRole !== 'L4' && (
                    <ExtrasManagementView
                      effectiveRole={effectiveRole}
                      crewCount={crew.length}
                      extras={extras}
                      scenes={scenes}
                      onCreateExtra={async (payload) => {
                        await createExtraPerson(user.uid, activeProjectId, payload);
                        showToast(`هنرور «${payload.fullName}» در لیست صحنه ثبت شد.`);
                      }}
                      onUpdateExtra={async (extraId, patch) => {
                        await updateExtraPerson(extraId, patch);
                        showToast('وضعیت هنرور و کترینگ به‌روزرسانی شد.');
                      }}
                      onDeleteExtra={async (extraId) => {
                        await deleteExtraPerson(extraId);
                        showToast('هنرور از لیست حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'equipment' && effectiveRole !== 'L4' && (
                    <EquipmentRentalView
                      effectiveRole={effectiveRole}
                      equipmentItems={equipmentItems}
                      onCreateEquipment={async (payload) => {
                        await createEquipmentItem(user.uid, activeProjectId, payload);
                        showToast(`تجهیز «${payload.name}» در فهرست کرایه ثبت شد.`);
                      }}
                      onUpdateStatus={async (equipmentId, status) => {
                        await updateEquipmentStatus(equipmentId, status);
                        showToast('وضعیت تحویل تجهیز به‌روزرسانی شد.');
                      }}
                      onDeleteEquipment={async (equipmentId) => {
                        await deleteEquipmentItem(equipmentId);
                        showToast('تجهیز از لیست حذف شد.');
                      }}
                      onSyncToHotCost={
                        effectiveRole === 'L1'
                          ? async (amountToman) => {
                              const equipBudget =
                                budgetItems.find(
                                  (b) =>
                                    b.department === 'cinematography' ||
                                    b.title.includes('دوربین') ||
                                    b.title.includes('تجهیز')
                                ) ?? budgetItems[0];
                              if (!equipBudget) {
                                showToast('ردیف بودجه‌ای برای همگام‌سازی یافت نشد.');
                                return;
                              }
                              await handleUpdateHotCost(
                                equipBudget,
                                equipBudget.actualToman,
                                amountToman
                              );
                            }
                          : undefined
                      }
                      onPrintEquipment={() => triggerPrintSheet('equipment')}
                    />
                  )}

                  {activeTab === 'dpr' && (
                    <DailyReportsView
                      effectiveRole={effectiveRole}
                      authorName={`${actorName} (${effectiveRole})`}
                      reports={dailyReports}
                      continuityTakes={continuityTakes}
                      onPrintDpr={(rep) => {
                        setSelectedPrintDpr(rep ?? null);
                        triggerPrintSheet('dpr');
                      }}
                      onCreateReport={async (payload) => {
                        await createDailyReport(user.uid, payload, activeProjectId);
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            targetScope: 'all',
                            targetDepartment: 'all',
                            title: `انتشار گزارش روزانه صحنه (DPR) روز ${toPersianDigits(payload.shootDay)}`,
                            body: `ساعت Wrap: ${payload.wrapTime} · ${payload.sceneNotes.slice(0, 120)}`,
                            kind: 'task',
                            severity: 'info',
                          },
                          activeProjectId
                        );
                        showToast('گزارش روزانه صحنه ثبت و منتشر شد.');
                      }}
                      onUpdateReport={async (reportId, patch) => {
                        await updateDailyReport(reportId, patch);
                        logAudit('dpr.update', 'dailyReport', reportId, 'ویرایش گزارش روزانه صحنه (DPR)', 'info');
                        showToast('ویرایش گزارش روزانه ذخیره شد.');
                      }}
                      onDeleteReport={async (reportId) => {
                        await deleteDailyReport(reportId);
                        logAudit('dpr.delete', 'dailyReport', reportId, 'حذف گزارش روزانه صحنه (DPR)', 'warning');
                        showToast('گزارش روزانه حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'dailies' && effectiveRole !== 'L4' && (
                    <DailiesReviewView
                      roleLevel={effectiveRole}
                      userName={actorName}
                      projectId={activeProjectId}
                      projectTitle={activeProject?.title ?? 'کلاکت'}
                      scenes={scenes}
                      shots={storyboardShots}
                      takes={continuityTakes}
                      reviews={dailiesReviews}
                      postStages={postStages}
                      festivalTargets={festivalTargets}
                      onUpdatePostStage={async (stageId, patch) => {
                        await updatePostStage(stageId, patch);
                        showToast('مرحله پس‌تولید به‌روزرسانی شد.');
                      }}
                      onCreateFestivalTarget={async (payload) => {
                        await createFestivalTarget(user.uid, activeProjectId, payload);
                        showToast(`جشنواره «${payload.name}» ثبت شد.`);
                      }}
                      onUpdateFestivalStatus={async (targetId, status) => {
                        await updateFestivalTargetStatus(targetId, status);
                        showToast('وضعیت ارسال جشنواره به‌روزرسانی شد.');
                      }}
                      onDeleteFestivalTarget={async (targetId) => {
                        await deleteFestivalTarget(targetId);
                        showToast('هدف جشنواره حذف شد.');
                      }}
                      onCreateReview={async (payload) => {
                        await createDailiesReview(user.uid, activeProjectId, payload);
                        showToast(`نسخه بازبینی «${payload.title}» ثبت شد.`);
                      }}
                      onAddComment={async (review: DailiesReview, comment: DailiesComment) => {
                        await updateDailiesReviewComments(review.reviewId, [
                          ...review.comments,
                          comment,
                        ]);
                      }}
                      onToggleCommentResolved={async (review: DailiesReview, commentId: string) => {
                        const updated = review.comments.map((c) =>
                          c.id === commentId ? { ...c, resolved: !c.resolved } : c
                        );
                        await updateDailiesReviewComments(review.reviewId, updated);
                      }}
                      onUpdateStatus={async (reviewId, status) => {
                        await updateDailiesReviewStatus(reviewId, status);
                        showToast('وضعیت بازبینی راش به‌روزرسانی شد.');
                      }}
                      onUpdateMedia={async (reviewId, patch) => {
                        await updateDailiesReviewMedia(reviewId, patch);
                        showToast('ویدیو و تنظیمات فریم‌ریت راش ذخیره شد.');
                      }}
                      onConvertCommentToTask={async (review, comment) => {
                        const editorLead =
                          crew.find((c) => c.department === 'editing') ?? crew[0];
                        await createTask(
                          user.uid,
                          user.uid,
                          {
                            title: `اصلاح تدوین ${review.title} [${comment.timecode}]`,
                            description: `یادداشت ${comment.authorName} روی تایم‌کد ${comment.timecode} (${review.version}): ${comment.body}`,
                            phase: 'post_production',
                            department: 'editing',
                            sceneNumber: review.sceneNumber,
                            assigneeMemberId: editorLead?.memberId ?? 'crew_06',
                            assigneeName: editorLead?.name ?? 'الهام نادری',
                            priority: 'high',
                            dueDateIso: new Date().toISOString().slice(0, 10),
                            stages: [
                              { id: `st_${Date.now()}_1`, title: `اعمال اصلاح در تایم‌کد ${comment.timecode}`, done: false },
                              { id: `st_${Date.now()}_2`, title: 'خروجی نسخه جدید و ارسال برای بازبینی', done: false },
                            ],
                          },
                          activeProjectId
                        );
                        showToast('یادداشت تایم‌کددار به تسک تدوین تبدیل شد.');
                      }}
                      onShareToEditingChannel={async (review) => {
                        await sendChannelMessage(
                          user.uid,
                          {
                            channel: 'editing',
                            senderUid: user.uid,
                            senderName: `${actorName} (${verifiedSenderRole})`,
                            senderRole: verifiedSenderRole,
                            body: `بازبینی راش «${review.title}» (${review.version} · سکانس ${review.sceneNumber}) آماده بررسی است. تعداد یادداشت‌های تایم‌کددار: ${toPersianDigits(review.comments.length)}.`,
                            linkedTaskTitle: review.title,
                          },
                          activeProjectId
                        );
                        showToast('پیام بازبینی در کانال #تدوین ارسال شد.');
                      }}
                      ditBackupLogs={ditBackupLogs}
                      onCreateDitBackupLog={async (payload) => {
                        const newId = await createDitBackupLog(user.uid, activeProjectId, payload);
                        logAudit(
                          'dit.backup_log',
                          'ditBackupLog',
                          newId,
                          `ثبت بکاپ ۳-۲-۱ کارت ${payload.cardLabel} (روز ${toPersianDigits(payload.shootDay)})`,
                          payload.verified321 ? 'info' : 'warning'
                        );
                        showToast(`بکاپ کارت ${payload.cardLabel} در دفتر DIT ثبت شد.`);
                      }}
                      onToggleDitBackupVerified={async (backupId, verified321) => {
                        await updateDitBackupLog(backupId, { verified321 });
                        showToast(
                          verified321 ? 'تاییدیه بکاپ ۳-۲-۱ ثبت شد.' : 'وضعیت تایید بکاپ به حالت ناقص برگشت.'
                        );
                      }}
                      onDeleteDitBackupLog={async (backupId) => {
                        await deleteDitBackupLog(backupId);
                        logAudit('dit.backup_delete', 'ditBackupLog', backupId, 'حذف رکورد بکاپ DIT', 'warning');
                        showToast('رکورد بکاپ DIT حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'tasks' && (
                    <TasksPipelineView
                      effectiveRole={effectiveRole}
                      effectiveDept={effectiveDept}
                      actorName={actorName}
                      currentMemberId={activePreset.memberId}
                      tasks={tasks}
                      scenes={scenes}
                      crew={crew}
                      onCreateTask={async (payload: {
                        title: string;
                        description: string;
                        phase: ProductionPhase;
                        department: DepartmentId;
                        visibility: TaskVisibility;
                        sceneId?: string;
                        sceneNumber?: string;
                        shootDay?: number;
                        startDateIso?: string;
                        dependsOnTaskIds?: string[];
                        milestoneTag?: string;
                        assigneeMemberId: string;
                        assigneeName: string;
                        priority: TaskPriority;
                        dueDateIso: string;
                        stages: TaskStage[];
                      }) => {
                        await createTask(user.uid, user.uid, payload, activeProjectId);
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            targetScope: payload.visibility === 'l1_only' ? 'L1' : 'all',
                            targetDepartment: payload.department,
                            title: `وظیفه جدید ارجاع شد: ${payload.title}`,
                            body: `مسئول اجرا: ${payload.assigneeName}`,
                            kind: 'task',
                            severity: payload.priority === 'critical' ? 'critical' : 'info',
                          },
                          activeProjectId
                        );
                        showToast('وظیفه جدید در جدول و تایم‌لاین ثبت شد.');
                      }}
                      onUpdateTaskMeta={async (taskId, patch) => {
                        await updateTaskMetadata(taskId, patch);
                        showToast('تنظیمات اتصال تایم‌لاین و سطح دسترسی تسک ذخیره شد.');
                      }}
                      onToggleStage={handleToggleStage}
                      onAddStage={handleAddStage}
                      onChangeStatus={async (task, nextStatus: TaskStatus) => {
                        await updateTaskStatus(task.taskId, nextStatus);
                        showToast('وضعیت تسک تغییر یافت.');
                      }}
                      onDeleteTask={async (taskId) => {
                        const target = tasks.find((t) => t.taskId === taskId);
                        await deleteTask(taskId);
                        logAudit('task.delete', 'task', taskId, `حذف تسک «${target?.title ?? taskId}»`, 'warning');
                        showToast('تسک حذف شد.');
                      }}
                      onJumpToSchedule={() => setActiveTab('schedule')}
                      onPrintTasks={() => triggerPrintSheet('tasks')}
                    />
                  )}

                  {activeTab === 'messaging' && (
                    <MessagingNotificationsView
                      effectiveRole={effectiveRole}
                      currentActorName={actorName}
                      messages={messages}
                      tasks={tasks}
                      crew={crew}
                      locations={locations}
                      onSendMessage={async (payload) => {
                        await sendChannelMessage(
                          user.uid,
                          {
                            channel: payload.channel,
                            senderUid: user.uid,
                            senderName: `${actorName} (${verifiedSenderRole})`,
                            senderRole: verifiedSenderRole,
                            body: payload.body,
                            linkedTaskTitle: payload.linkedTaskTitle,
                            attachmentLabel: payload.attachmentLabel,
                            attachmentUrl: payload.attachmentUrl,
                            attachmentLocalMediaId: payload.attachmentLocalMediaId,
                            attachmentKind: payload.attachmentKind,
                          },
                          activeProjectId
                        );
                      }}
                      onTogglePin={async (messageId, nextPinned) => {
                        await toggleMessagePin(messageId, nextPinned);
                        showToast(nextPinned ? 'پیام در بالای کانال پین شد.' : 'پین پیام برداشته شد.');
                      }}
                      onDeleteMessage={async (messageId) => {
                        await deleteChannelMessage(messageId);
                        showToast('پیام از کانال حذف شد.');
                      }}
                      onSendBroadcastAlert={async (payload) => {
                        await dispatchNotification(
                          user.uid,
                          user.uid,
                          {
                            ...payload,
                            kind: 'callsheet',
                          },
                          activeProjectId
                        );
                        showToast('اعلان آنی برای گروه هدف منتشر شد.');
                      }}
                    />
                  )}

                  {activeTab === 'documents' && effectiveRole !== 'L4' && (
                    <DocumentsVaultView
                      effectiveRole={effectiveRole}
                      effectiveDept={effectiveDept}
                      uploaderName={actorName}
                      documents={documents}
                      onCreateDocument={async (payload) => {
                        await createProjectDocument(user.uid, payload, activeProjectId);
                        showToast(`سند «${payload.title}» ثبت شد.`);
                      }}
                      onUpdateDocument={async (docId, patch) => {
                        await updateProjectDocument(docId, patch);
                        logAudit('document.update', 'document', docId, `ویرایش سند «${patch.title ?? docId}»`, 'info');
                        showToast('اطلاعات سند به‌روزرسانی شد.');
                      }}
                      onDeleteDocument={async (docId) => {
                        const target = documents.find((d) => d.docId === docId);
                        await deleteProjectDocument(docId);
                        logAudit('document.delete', 'document', docId, `حذف سند «${target?.title ?? docId}»`, 'warning');
                        showToast('سند از خزانه حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'crew' && (effectiveRole === 'L1' || effectiveRole === 'L2') && (
                    <CrewPerformanceView
                      effectiveRole={effectiveRole}
                      effectiveDept={effectiveDept}
                      crew={crew}
                      users={users}
                      crewPrivateMap={crewPrivateMap}
                      tasks={tasks}
                      timecards={timecards}
                      auditLogs={auditLogs}
                      onUpdateCrewMember={async (memberId, patch) => {
                        await updateCrewMemberStatusOrRole(memberId, patch);
                        showToast('اطلاعات عضو تیم به‌روزرسانی شد.');
                      }}
                      onDeleteCrewMember={async (memberId) => {
                        const target = crew.find((c) => c.memberId === memberId);
                        await deleteCrewMember(memberId);
                        logAudit(
                          'crew.delete',
                          'crewMember',
                          memberId,
                          `حذف عضو تیم «${target?.name ?? memberId}» و پرونده محرمانه مرتبط`,
                          'critical'
                        );
                        showToast(`عضو تیم «${target?.name ?? ''}» حذف شد.`);
                      }}
                      onUpdateUserRbac={async (targetUid, patch) => {
                        const targetUser = users.find((u) => u.uid === targetUid);
                        await updateUserAccountRbac(targetUid, patch);
                        logAudit(
                          'rbac.role_change',
                          'user',
                          targetUid,
                          `تغییر سطح دسترسی «${targetUser?.displayName || targetUid}» به ${patch.roleLevel}`,
                          'critical'
                        );
                        showToast(`سطح دسترسی کاربر به ${patch.roleLevel} تغییر یافت.`);
                      }}
                      onCreateCrewMember={async (payload) => {
                        await createCrewMember(user.uid, activeProjectId, {
                          name: payload.name,
                          jobTitle: payload.jobTitle,
                          roleLevel: payload.roleLevel,
                          department: payload.department,
                          status: payload.status,
                          email: '',
                          phone: payload.phone || '',
                          dailyRateToman: payload.dailyRateToman ?? 0,
                        });
                        showToast(`عضو جدید «${payload.name}» به پروژه اضافه شد.`);
                      }}
                      onCreateTimecard={async (payload) => {
                        await createTimecard(user.uid, activeProjectId, payload);
                        showToast(`تایم‌کارت روز ${toPersianDigits(payload.shootDay)} ثبت شد.`);
                      }}
                      onUpdateTimecardStatus={async (timecardId, status) => {
                        await updateTimecardStatus(timecardId, status);
                        showToast('وضعیت تایم‌کارت به‌روزرسانی شد.');
                      }}
                      onDeleteTimecard={async (timecardId) => {
                        await deleteTimecard(timecardId);
                        showToast('تایم‌کارت حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'budget' && effectiveRole === 'L1' && (
                    <BudgetHotCostView
                      budgetItems={budgetItems}
                      purchaseOrders={purchaseOrders}
                      equipmentItems={equipmentItems}
                      timecards={timecards}
                      crewPrivateMap={crewPrivateMap}
                      deptPackages={deptPackages}
                      scenes={scenes}
                      onUpdateHotCost={handleUpdateHotCost}
                      onUpdateBudgetItem={async (itemId, patch) => {
                        await updateBudgetItem(itemId, patch);
                        logAudit(
                          'budget.update',
                          'budgetItem',
                          itemId,
                          `ویرایش ردیف بودجه «${patch.title ?? itemId}»`,
                          'warning'
                        );
                        showToast('ویرایش ردیف بودجه ذخیره شد.');
                      }}
                      onDeleteBudgetItem={async (itemId) => {
                        const target = budgetItems.find((b) => b.itemId === itemId);
                        await deleteBudgetItem(itemId);
                        logAudit(
                          'budget.delete',
                          'budgetItem',
                          itemId,
                          `حذف ردیف بودجه «${target?.title ?? itemId}» (${target?.accountCode ?? ''})`,
                          'critical'
                        );
                        showToast('ردیف بودجه حذف شد.');
                      }}
                      onPrintBudget={() => triggerPrintSheet('budget')}
                      onCreateBudgetItem={async (payload) => {
                        await createBudgetItem(user.uid, payload, activeProjectId);
                        showToast('ردیف بودجه جدید ثبت شد.');
                      }}
                      onCreatePurchaseOrder={async (payload) => {
                        await createPurchaseOrder(user.uid, activeProjectId, payload);
                        showToast(`حواله خرید «${payload.vendorName}» ثبت شد.`);
                      }}
                      onUpdatePurchaseOrderStatus={async (poId, status) => {
                        await updatePurchaseOrderStatus(poId, status);
                        showToast('وضعیت حواله خرید به‌روزرسانی شد.');
                      }}
                      onDeletePurchaseOrder={async (poId) => {
                        await deletePurchaseOrder(poId);
                        showToast('حواله خرید حذف شد.');
                      }}
                    />
                  )}

                  {activeTab === 'ai' && (effectiveRole === 'L1' || effectiveRole === 'L2') && (
                    <AiCopilotAutomationView
                      effectiveRole={effectiveRole}
                      automationRules={automationRules}
                      onRunAnalysis={handleRunAiAnalysis}
                      onApplyBottleneckAction={handleApplyBottleneckAction}
                      onCreateAutomation={async (payload) => {
                        await createAutomationRule(user.uid, payload, activeProjectId);
                        showToast(`قانون اتومیشن «${payload.name}» فعال شد.`);
                      }}
                      onToggleRule={async (rule) => {
                        await toggleAutomationRule(rule.ruleId, !rule.enabled);
                        showToast(rule.enabled ? 'قانون اتومیشن متوقف شد.' : 'قانون اتومیشن فعال شد.');
                      }}
                      onDeleteRule={async (ruleId) => {
                        const target = automationRules.find((r) => r.ruleId === ruleId);
                        await deleteAutomationRule(ruleId);
                        logAudit(
                          'automation.delete',
                          'automationRule',
                          ruleId,
                          `حذف قانون اتومیشن «${target?.name ?? ruleId}»`,
                          'warning'
                        );
                        showToast('قانون اتومیشن حذف شد.');
                      }}
                    />
                  )}
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </ErrorBoundary>
          </main>

          {/* Compact Mobile On-Set Quick Bar (h-12 so Header + Bar <= 15% of mobile viewport) */}
          <nav
            aria-label="نوار سریع سر صحنه"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 h-12 studio-glass border-t border-line grid grid-cols-5"
          >
            {[
              { id: 'callsheet' as TabId, label: 'آفیش', icon: ClipboardCheck },
              { id: 'continuity' as TabId, label: 'کلاکت', icon: ListChecks },
              { id: 'locations' as TabId, label: 'لوکیشن', icon: MapPin },
              { id: 'messaging' as TabId, label: 'پیام‌ها', icon: MessageSquare },
            ].map((btn) => {
              const Icon = btn.icon;
              const isActive = activeTab === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setActiveTab(btn.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                    isActive ? 'text-accent-text font-bold' : 'text-ink-secondary'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-ink-secondary cursor-pointer"
            >
              <Search className="w-4 h-4 text-accent-text" />
              <span>جست‌وجو</span>
            </button>
          </nav>
        </div>

        {/* Slide-Over Live Notifications Center Drawer */}
        <AnimatePresence>
          {notifOpen && (
            <div className="fixed inset-0 z-50 flex justify-end" dir="rtl">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setNotifOpen(false)}
                className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
              />
              <motion.aside
                initial={{ x: '-100%', opacity: 0.6 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: '-100%', opacity: 0.6 }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                className="relative z-10 mr-auto w-full max-w-md h-full bg-surface border-r border-line flex flex-col shadow-[var(--cl-shadow-overlay)]"
              >
                <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-accent-soft border border-accent-border text-accent-text flex items-center justify-center">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-ink font-display">مرکز اعلان‌های آنی</h2>
                      <p className="text-[11px] text-ink-muted">
                        {toPersianDigits(unreadCount)} اعلان خوانده‌نشده
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="بستن اعلان‌ها"
                    className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-6 py-3 border-b border-line flex items-center justify-between gap-2 bg-surface-inset">
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-surface border border-line">
                    <button
                      type="button"
                      onClick={() => setNotifFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        notifFilter === 'all' ? 'bg-accent text-accent-ink font-semibold' : 'text-ink-secondary'
                      }`}
                    >
                      همه ({toPersianDigits(relevantNotifications.length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifFilter('unread')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        notifFilter === 'unread' ? 'bg-accent text-accent-ink font-semibold' : 'text-ink-secondary'
                      }`}
                    >
                      خوانده‌نشده ({toPersianDigits(unreadCount)})
                    </button>
                  </div>

                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] text-accent-text hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      خواندن همه
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-line px-6">
                  {visibleNotifications.length === 0 ? (
                    <div className="text-center py-14 space-y-2">
                      <Bell className="w-8 h-8 text-ink-muted mx-auto opacity-50" />
                      <p className="text-xs text-ink-muted">اعلانی در این نما وجود ندارد.</p>
                    </div>
                  ) : (
                    visibleNotifications.slice(0, 20).map((n) => {
                      const isRead = n.readByUids.includes(user.uid);
                      return (
                        <div key={n.notifId} className="py-4 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`text-xs font-semibold leading-snug ${
                                n.severity === 'critical'
                                  ? 'text-red-500 dark:text-red-400'
                                  : n.severity === 'warning'
                                  ? 'text-amber-600 dark:text-amber-300'
                                  : 'text-ink'
                              }`}
                            >
                              {n.title}
                            </span>
                            {!isRead && (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n, user.uid)}
                                className="text-[11px] text-accent-text hover:underline shrink-0 cursor-pointer"
                              >
                                خوانده شد
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-ink-secondary leading-relaxed">{n.body}</p>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="px-6 py-3.5 border-t border-line bg-surface-inset flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      setActiveTab('messaging');
                    }}
                    className="text-xs font-semibold text-accent-text hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    باز کردن پیام‌رسان دپارتمان‌ها
                  </button>
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Slide-Over Workspace Customizer Drawer */}
        <WorkspaceCustomizerDrawer
          open={customizerOpen}
          onClose={() => setCustomizerOpen(false)}
          onApplyPresetTab={(tab) => {
            if (allowedNavItems.some((i) => i.id === tab)) {
              setActiveTab(tab as TabId);
            }
          }}
          onNotify={showToast}
        />

        {/* Global Command Palette (Ctrl/Cmd+K) */}
        <CommandPaletteModal
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          effectiveRole={effectiveRole}
          navItems={NAV_ITEMS.map((item) => ({
            id: item.id,
            label: item.label,
            groupLabel: NAV_GROUPS.find((g) => g.id === item.group)?.label ?? '',
            allowedRoles: item.allowedRoles,
          }))}
          scenes={scenes}
          crew={crew}
          tasks={tasks}
          locations={locations}
          equipmentItems={equipmentItems}
          documents={documents}
          dailiesReviews={dailiesReviews}
          extras={effectiveRole !== 'L4' ? extras : []}
          lookbookAssets={lookbookAssets}
          deptPackages={effectiveRole !== 'L4' ? deptPackages : []}
          onNavigate={(tab) => setActiveTab(tab as TabId)}
          onTriggerAction={handlePaletteQuickAction}
        />

        {/* On-Set Voice Waste Modal — 4-stage pipeline */}
        <VoiceWasteModal
          open={voiceModalOpen}
          onClose={() => setVoiceModalOpen(false)}
          effectiveRole={effectiveRole}
          userUid={user.uid}
          userName={actorName}
          projectId={activeProjectId}
          crewMembers={crew}
          tasks={voiceWasteTasks}
          onCreateVoiceWaste={async (payload) => {
            await createVoiceWasteTask(user.uid, activeProjectId, payload);
          }}
          onUpdateEntry={async (wasteId, patch) => {
            await updateVoiceWasteEntry(wasteId, patch);
          }}
          onPromoteToTask={async (item, assigneeName, assigneeMemberId) => {
            const todayIso = new Date().toISOString().slice(0, 10);
            const activePhase =
              activeProject?.status === 'post_production'
                ? 'post_production'
                : activeProject?.status === 'pre_production'
                  ? 'pre_production'
                  : 'production';
            const taskId = await createTask(
              user.uid,
              user.uid,
              {
                title: item.title,
                description: item.transcript || item.title,
                phase: activePhase,
                department: item.department,
                visibility: 'all_crew',
                sceneNumber: item.sceneNumber,
                milestoneTag: 'دیتای پرت',
                assigneeMemberId,
                assigneeName,
                priority: urgencyToTaskPriority(item.urgency),
                dueDateIso: todayIso,
                stages: [
                  { id: `stg_${Date.now()}_1`, title: 'دریافت و تأیید اولیه', done: false },
                  { id: `stg_${Date.now()}_2`, title: 'اجرا و تحویل', done: false },
                ],
              },
              activeProjectId
            );
            return taskId;
          }}
          onDeleteTask={async (wasteId) => {
            await deleteVoiceWasteTask(wasteId);
            showToast('گزارش دیتای پرت حذف شد.');
          }}
          onOpenTasksBoard={() => setActiveTab('tasks')}
          onOfflineQueued={async () => {
            const items = await listOfflineVoiceQueue();
            setPendingOfflineCount(items.length);
          }}
          onNotify={showToast}
        />

        {/* Role Access Matrix Modal (Per-Project L1–L4 Differentiation) */}
        <RoleAccessMatrixModal
          open={roleMatrixOpen}
          onClose={() => setRoleMatrixOpen(false)}
          projectTitle={activeProject?.title ?? 'کلاکت'}
          effectiveRole={effectiveRole}
          effectiveDept={effectiveDept}
          effectiveJobTitle={effectiveJobTitle}
          roleSourceLabel={roleSourceLabel}
          canSimulate={actualRole === 'L1'}
          isSimulating={isSimulatingRole}
          onSelectPreviewRole={(role) => {
            const match = ROLE_PREVIEW_PRESETS.find((p) => p.role === role);
            if (match) {
              setPreviewPresetId(match.id);
              showToast(`نمای پیش‌نمایش به سطح ${role} تغییر کرد.`);
            }
          }}
        />

        {/* Director Live AI Copilot Drawer */}
        <DirectorCopilotDrawer
          open={copilotOpen}
          onClose={() => setCopilotOpen(false)}
          effectiveRole={effectiveRole}
          projectTitle={activeProject?.title ?? 'کلاکت'}
          scenes={scenes}
          takes={continuityTakes}
          extras={effectiveRole !== 'L4' ? extras : []}
          voiceWasteTasks={voiceWasteTasks}
        />

        {/* Spring Live Toast Feedback */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="fixed bottom-16 md:bottom-5 left-5 z-50 bg-surface border border-accent-border text-ink px-4 py-3 rounded-xl shadow-[var(--cl-shadow-overlay)] flex items-center gap-2.5 text-xs font-medium"
            >
              <CheckCircle2 className="w-4 h-4 text-accent-text shrink-0" />
              <span>{toast}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* A4 RTL Printable Sheet (hidden on screen, rendered cleanly for window.print) */}
      <PrintableProductionSheet
        kind={printKind}
        project={activeProject}
        callSheet={activeCallSheet}
        rsvps={rsvps}
        scenes={scenes}
        dailyReports={dailyReports}
        selectedDpr={selectedPrintDpr}
        breakdowns={scriptBreakdowns}
        continuityTakes={continuityTakes}
        continuityDay={printContinuityDay}
        storyboardShots={storyboardShots}
        equipmentItems={equipmentItems}
        budgetItems={effectiveRole === 'L1' ? budgetItems : []}
        tasks={tasks}
      />
    </>
  );
}
