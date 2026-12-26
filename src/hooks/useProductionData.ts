import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import {
  ActorScriptNote,
  AuditLogEntry,
  AutomationRule,
  AvailabilityBlock,
  BudgetItem,
  CallSheet,
  CallSheetRsvp,
  ChannelMessage,
  ClacketProject,
  ContinuityTake,
  CrewMember,
  CrewPrivate,
  CrewTimecard,
  DailiesReview,
  DailyReport,
  DepartmentPackage,
  DitBackupLog,
  EquipmentItem,
  ExtraPerson,
  FestivalTarget,
  LiveNotification,
  LookbookAsset,
  PostStage,
  ProductionLocation,
  ProductionTask,
  ProjectDocument,
  PurchaseOrder,
  RoleLevel,
  ScheduleScene,
  ScriptBreakdown,
  StoryboardShot,
  UserAccount,
  VoiceWasteTask,
} from '../types/clacket';

export interface ProductionDataState {
  projects: ClacketProject[];
  projectsLoaded: boolean;
  users: UserAccount[];
  crew: CrewMember[];
  crewPrivateMap: Record<string, CrewPrivate>;
  scenes: ScheduleScene[];
  callSheets: CallSheet[];
  rsvps: CallSheetRsvp[];
  dailyReports: DailyReport[];
  tasks: ProductionTask[];
  budgetItems: BudgetItem[];
  documents: ProjectDocument[];
  messages: ChannelMessage[];
  notifications: LiveNotification[];
  automationRules: AutomationRule[];
  storyboardShots: StoryboardShot[];
  scriptBreakdowns: ScriptBreakdown[];
  continuityTakes: ContinuityTake[];
  dailiesReviews: DailiesReview[];
  locations: ProductionLocation[];
  equipmentItems: EquipmentItem[];
  timecards: CrewTimecard[];
  purchaseOrders: PurchaseOrder[];
  extras: ExtraPerson[];
  lookbookAssets: LookbookAsset[];
  deptPackages: DepartmentPackage[];
  availabilities: AvailabilityBlock[];
  voiceWasteTasks: VoiceWasteTask[];
  postStages: PostStage[];
  festivalTargets: FestivalTarget[];
  auditLogs: AuditLogEntry[];
  actorScriptNotes: ActorScriptNote[];
  ditBackupLogs: DitBackupLog[];
  syncError: string | null;
}

export function useProductionData(
  firebaseUser: User | null,
  account: UserAccount | null,
  activeProjectId: string,
  selectedCallSheetId?: string | null
): ProductionDataState {
  const [projects, setProjects] = useState<ClacketProject[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [crew, setCrew] = useState<CrewMember[]>([]);
  const [crewPrivateMap, setCrewPrivateMap] = useState<Record<string, CrewPrivate>>({});
  const [scenes, setScenes] = useState<ScheduleScene[]>([]);
  const [callSheets, setCallSheets] = useState<CallSheet[]>([]);
  const [rsvps, setRsvps] = useState<CallSheetRsvp[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [tasks, setTasks] = useState<ProductionTask[]>([]);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [notifications, setNotifications] = useState<LiveNotification[]>([]);
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([]);
  const [storyboardShots, setStoryboardShots] = useState<StoryboardShot[]>([]);
  const [scriptBreakdowns, setScriptBreakdowns] = useState<ScriptBreakdown[]>([]);
  const [continuityTakes, setContinuityTakes] = useState<ContinuityTake[]>([]);
  const [dailiesReviews, setDailiesReviews] = useState<DailiesReview[]>([]);
  const [locations, setLocations] = useState<ProductionLocation[]>([]);
  const [equipmentItems, setEquipmentItems] = useState<EquipmentItem[]>([]);
  const [timecards, setTimecards] = useState<CrewTimecard[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [extras, setExtras] = useState<ExtraPerson[]>([]);
  const [lookbookAssets, setLookbookAssets] = useState<LookbookAsset[]>([]);
  const [deptPackages, setDeptPackages] = useState<DepartmentPackage[]>([]);
  const [availabilities, setAvailabilities] = useState<AvailabilityBlock[]>([]);
  const [voiceWasteTasks, setVoiceWasteTasks] = useState<VoiceWasteTask[]>([]);
  const [postStages, setPostStages] = useState<PostStage[]>([]);
  const [festivalTargets, setFestivalTargets] = useState<FestivalTarget[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [actorScriptNotes, setActorScriptNotes] = useState<ActorScriptNote[]>([]);
  const [ditBackupLogs, setDitBackupLogs] = useState<DitBackupLog[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  const actualRole: RoleLevel = account?.roleLevel ?? 'L4';
  const uid = firebaseUser?.uid ?? null;

  // Global projects listener (bounded for quota efficiency)
  useEffect(() => {
    if (!uid || !account) {
      setProjects([]);
      setProjectsLoaded(false);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'projects'), where('projectId', '>=', ''), limit(30)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ClacketProject)
          .sort((a, b) =>
            a.projectId === 'clacket_main'
              ? -1
              : b.projectId === 'clacket_main'
              ? 1
              : a.title.localeCompare(b.title, 'fa')
          );
        setProjects(list);
        setProjectsLoaded(true);
      },
      (err) => {
        console.error('projects listener error:', err);
        setProjectsLoaded(true);
      }
    );
    return () => unsub();
  }, [uid, account]);

  // Project-scoped collections with strict RBAC-aligned queries & quota-safe limit(...) caps
  useEffect(() => {
    if (!uid || !account || !activeProjectId) return;

    const unsubs: Array<() => void> = [];
    const onErr = (name: string) => (err: Error) => {
      console.error(`Listener error (${name}):`, err);
      setSyncError(`خطای همگام‌سازی در بخش ${name}`);
    };

    const projectFilter = where('projectId', '==', activeProjectId);

    // 1. Public crewMembers
    unsubs.push(
      onSnapshot(
        query(collection(db, 'crewMembers'), projectFilter, limit(150)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as CrewMember)
            .sort((a, b) => a.memberId.localeCompare(b.memberId));
          setCrew(list);
        },
        onErr('crewMembers')
      )
    );

    // 2. Schedule Scenes
    unsubs.push(
      onSnapshot(
        query(collection(db, 'scheduleScenes'), projectFilter, limit(250)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ScheduleScene)
            .sort((a, b) => a.shootDay - b.shootDay || a.sceneNumber.localeCompare(b.sceneNumber));
          setScenes(list);
        },
        onErr('scheduleScenes')
      )
    );

    // 3. Call Sheets
    unsubs.push(
      onSnapshot(
        query(collection(db, 'callSheets'), projectFilter, limit(60)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as CallSheet)
            .sort((a, b) => b.shootDay - a.shootDay);
          setCallSheets(list);
        },
        onErr('callSheets')
      )
    );

    // 4. Daily Reports (DPR)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'dailyReports'), projectFilter, limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as DailyReport)
            .sort((a, b) => b.shootDay - a.shootDay);
          setDailyReports(list);
        },
        onErr('dailyReports')
      )
    );

    // 5. Messages — STRICTLY filtered by role-authorized channels + bounded limit
    const msgQuery =
      actualRole === 'L1'
        ? query(collection(db, 'messages'), projectFilter, limit(250))
        : actualRole === 'L2' || actualRole === 'L3'
        ? query(
            collection(db, 'messages'),
            projectFilter,
            where('channel', 'in', ['general', 'production', 'cinematography', 'editing', 'art_support']),
            limit(250)
          )
        : query(collection(db, 'messages'), projectFilter, where('channel', '==', 'general'), limit(200));

    unsubs.push(
      onSnapshot(
        msgQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ChannelMessage)
            .sort((a, b) => {
              const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
              const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
              return ta - tb;
            });
          setMessages(list);
        },
        onErr('messages')
      )
    );

    // 6. Notifications
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), projectFilter, limit(150)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as LiveNotification)
            .sort((a, b) => {
              const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
              const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
              return tb - ta;
            });
          setNotifications(list);
        },
        onErr('notifications')
      )
    );

    // 7. Optical Storyboard Shots
    unsubs.push(
      onSnapshot(
        query(collection(db, 'storyboardShots'), projectFilter, limit(200)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as StoryboardShot)
            .sort((a, b) => a.sceneNumber.localeCompare(b.sceneNumber) || a.orderIndex - b.orderIndex);
          setStoryboardShots(list);
        },
        onErr('storyboardShots')
      )
    );

    // 8. On-Set Continuity & Digital Slate Logs
    unsubs.push(
      onSnapshot(
        query(collection(db, 'continuityLogs'), projectFilter, limit(400)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ContinuityTake)
            .sort((a, b) => {
              if (b.shootDay !== a.shootDay) return b.shootDay - a.shootDay;
              const sc = a.sceneNumber.localeCompare(b.sceneNumber);
              if (sc !== 0) return sc;
              const sh = a.shotNumber.localeCompare(b.shotNumber);
              if (sh !== 0) return sh;
              return a.takeNumber - b.takeNumber;
            });
          setContinuityTakes(list);
        },
        onErr('continuityLogs')
      )
    );

    // 9. Production Locations
    unsubs.push(
      onSnapshot(
        query(collection(db, 'locations'), projectFilter, limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ProductionLocation)
            .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
          setLocations(list);
        },
        onErr('locations')
      )
    );

    // 9b. V4/V5 Shared Production Collections (Lookbook, Availabilities, Voice Waste Tasks, Actor Script Notes)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'lookbookAssets'), projectFilter, limit(120)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as LookbookAsset)
            .sort((a, b) => a.title.localeCompare(b.title, 'fa'));
          setLookbookAssets(list);
        },
        onErr('lookbookAssets')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'availabilities'), projectFilter, limit(150)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as AvailabilityBlock)
            .sort((a, b) => a.startDateIso.localeCompare(b.startDateIso));
          setAvailabilities(list);
        },
        onErr('availabilities')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'voiceWasteTasks'), projectFilter, limit(150)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as VoiceWasteTask)
            .sort((a, b) => {
              const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
              const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
              return tb - ta;
            });
          setVoiceWasteTasks(list);
        },
        onErr('voiceWasteTasks')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'actorScriptNotes'), projectFilter, limit(150)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ActorScriptNote)
            .sort((a, b) => a.shootDay - b.shootDay || a.sceneNumber.localeCompare(b.sceneNumber));
          setActorScriptNotes(list);
        },
        onErr('actorScriptNotes')
      )
    );

    // 10a. 4-Tier RBAC Tasks Listener (bounded)
    const tasksQuery =
      actualRole === 'L1'
        ? query(collection(db, 'tasks'), projectFilter, limit(300))
        : actualRole === 'L2'
        ? query(
            collection(db, 'tasks'),
            projectFilter,
            where('visibility', 'in', ['l1_l2', 'l1_l3', 'all_crew']),
            limit(300)
          )
        : actualRole === 'L3'
        ? query(
            collection(db, 'tasks'),
            projectFilter,
            where('visibility', 'in', ['l1_l3', 'all_crew']),
            limit(250)
          )
        : query(collection(db, 'tasks'), projectFilter, where('visibility', '==', 'all_crew'), limit(200));

    unsubs.push(
      onSnapshot(
        tasksQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ProductionTask)
            .sort((a, b) => {
              const prio = { critical: 0, high: 1, medium: 2, low: 3 };
              return prio[a.priority] - prio[b.priority];
            });
          setTasks(list);
        },
        onErr('tasks')
      )
    );

    // 10b. L1–L3 restricted collections (Documents, Breakdowns, Dailies, Equipment, Timecards, V4, DIT Backups)
    if (actualRole === 'L1' || actualRole === 'L2' || actualRole === 'L3') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'documents'), projectFilter, where('visibility', '==', 'l1_l3'), limit(150)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ProjectDocument);
            setDocuments(list);
          },
          onErr('documents')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'scriptBreakdowns'), projectFilter, where('visibility', '==', 'l1_l3'), limit(200)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as ScriptBreakdown)
              .sort((a, b) => a.sceneNumber.localeCompare(b.sceneNumber));
            setScriptBreakdowns(list);
          },
          onErr('scriptBreakdowns')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'dailiesReviews'), projectFilter, where('visibility', '==', 'l1_l3'), limit(120)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as DailiesReview)
              .sort((a, b) => a.sceneNumber.localeCompare(b.sceneNumber));
            setDailiesReviews(list);
          },
          onErr('dailiesReviews')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'equipmentItems'), projectFilter, where('visibility', '==', 'l1_l3'), limit(200)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as EquipmentItem)
              .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name, 'fa'));
            setEquipmentItems(list);
          },
          onErr('equipmentItems')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'timecards'), projectFilter, where('visibility', '==', 'l1_l3'), limit(300)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as CrewTimecard)
              .sort((a, b) => b.shootDay - a.shootDay || a.crewName.localeCompare(b.crewName, 'fa'));
            setTimecards(list);
          },
          onErr('timecards')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'extrasRegistry'), projectFilter, where('visibility', '==', 'l1_l3'), limit(200)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as ExtraPerson)
              .sort((a, b) => a.shootDay - b.shootDay || a.fullName.localeCompare(b.fullName, 'fa'));
            setExtras(list);
          },
          onErr('extrasRegistry')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'deptPackages'), projectFilter, where('visibility', '==', 'l1_l3'), limit(120)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as DepartmentPackage)
              .sort((a, b) => a.department.localeCompare(b.department) || a.title.localeCompare(b.title, 'fa'));
            setDeptPackages(list);
          },
          onErr('deptPackages')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'postStages'), projectFilter, where('visibility', '==', 'l1_l3'), limit(50)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as PostStage)
              .sort((a, b) => a.orderIndex - b.orderIndex);
            setPostStages(list);
          },
          onErr('postStages')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'festivalTargets'), projectFilter, where('visibility', '==', 'l1_l3'), limit(100)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as FestivalTarget)
              .sort((a, b) => a.deadlineIso.localeCompare(b.deadlineIso));
            setFestivalTargets(list);
          },
          onErr('festivalTargets')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'ditBackupLogs'), projectFilter, where('visibility', '==', 'l1_l3'), limit(150)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as DitBackupLog)
              .sort((a, b) => {
                const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
                const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
                return tb - ta;
              });
            setDitBackupLogs(list);
          },
          onErr('ditBackupLogs')
        )
      );
    } else {
      setDocuments([]);
      setScriptBreakdowns([]);
      setDailiesReviews([]);
      setEquipmentItems([]);
      setTimecards([]);
      setExtras([]);
      setDeptPackages([]);
      setPostStages([]);
      setFestivalTargets([]);
      setDitBackupLogs([]);
    }

    // 11. L1–L2 Automation Rules
    if (actualRole === 'L1' || actualRole === 'L2') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'automationRules'), projectFilter, where('visibility', '==', 'l1_l2'), limit(60)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as AutomationRule);
            setAutomationRules(list);
          },
          onErr('automationRules')
        )
      );
    } else {
      setAutomationRules([]);
    }

    // 12. L1-ONLY Budget, Purchase Orders, Private Crew Contracts (project-isolated), Users, & Immutable Audit Logs
    if (actualRole === 'L1') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'budgetItems'), projectFilter, limit(200)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as BudgetItem)
              .sort((a, b) => a.accountCode.localeCompare(b.accountCode));
            setBudgetItems(list);
          },
          onErr('budgetItems')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'purchaseOrders'), projectFilter, limit(200)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as PurchaseOrder)
              .sort((a, b) => b.dateIso.localeCompare(a.dateIso));
            setPurchaseOrders(list);
          },
          onErr('purchaseOrders')
        )
      );

      // Multi-project isolation for crewPrivate with seamless legacy clacket_main compatibility
      const crewPrivQuery =
        activeProjectId === 'clacket_main'
          ? query(collection(db, 'crewPrivate'), limit(150))
          : query(collection(db, 'crewPrivate'), projectFilter, limit(150));

      unsubs.push(
        onSnapshot(
          crewPrivQuery,
          (snap) => {
            const map: Record<string, CrewPrivate> = {};
            snap.docs.forEach((d) => {
              const item = d.data() as CrewPrivate;
              if (
                activeProjectId === 'clacket_main'
                  ? !item.projectId || item.projectId === 'clacket_main'
                  : item.projectId === activeProjectId
              ) {
                map[item.memberId] = item;
              }
            });
            setCrewPrivateMap(map);
          },
          onErr('crewPrivate')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => {
            const roleOrder: Record<RoleLevel, number> = { L1: 0, L2: 1, L3: 2, L4: 3 };
            const list = snap.docs
              .map((d) => d.data() as UserAccount)
              .sort(
                (a, b) =>
                  roleOrder[a.roleLevel] - roleOrder[b.roleLevel] ||
                  a.displayName.localeCompare(b.displayName, 'fa')
              );
            setUsers(list);
          },
          onErr('users')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'auditLogs'), projectFilter, limit(200)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as AuditLogEntry)
              .sort((a, b) => {
                const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
                const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
                return tb - ta;
              });
            setAuditLogs(list);
          },
          onErr('auditLogs')
        )
      );
    } else {
      setBudgetItems([]);
      setPurchaseOrders([]);
      setCrewPrivateMap({});
      setUsers([]);
      setAuditLogs([]);
    }

    setSyncError(null);
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [uid, account, actualRole, activeProjectId]);

  // Active Call Sheet RSVPs listener (bounded)
  const resolvedCallSheetId =
    (selectedCallSheetId && callSheets.some((c) => c.callSheetId === selectedCallSheetId)
      ? selectedCallSheetId
      : callSheets[0]?.callSheetId) ?? null;

  useEffect(() => {
    if (!uid || !account || !resolvedCallSheetId) {
      setRsvps([]);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'callSheets', resolvedCallSheetId, 'rsvps'),
        where('projectId', '==', activeProjectId),
        limit(150)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CallSheetRsvp)
          .sort((a, b) => a.memberId.localeCompare(b.memberId));
        setRsvps(list);
      },
      (err) => console.error('RSVP listener error:', err)
    );
    return () => unsub();
  }, [uid, account, activeProjectId, resolvedCallSheetId]);

  return {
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
    syncError,
  };
}
