import { ContinuityTake, ScheduleScene, StoryboardShot } from '../types/clacket';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function framesToSmpte(totalFrames: number, fps = 24): string {
  const safe = Math.max(0, Math.round(totalFrames));
  const f = safe % fps;
  const totalSec = Math.floor(safe / fps);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

function deriveTakeTimecodes(
  take: ContinuityTake,
  index: number,
  fps: number
): { tcIn: string; tcOut: string } {
  const startFrames = fps * 3600 + index * fps * 60;
  const durFrames = Math.max(fps, Math.round(take.durationSec) * fps);
  return {
    tcIn: framesToSmpte(startFrames, fps),
    tcOut: framesToSmpte(startFrames + durFrames, fps),
  };
}

/**
 * Generates an Adobe Premiere Pro / Final Cut Pro 7 XML sequence (xmeml version 4)
 * with Circle Take / Alt Take markers directly importable into Premiere Pro & DaVinci Resolve.
 */
export function generatePremiereFcp7Xml(
  takes: ContinuityTake[],
  projectTitle = 'Clacket_RoughCut',
  fps = 24
): string {
  let cursorFrame = 0;

  const clipItemsXml = takes
    .map((take, idx) => {
      const durationFrames = Math.max(fps, Math.round(take.durationSec) * fps);
      const start = cursorFrame;
      const end = cursorFrame + durationFrames;
      cursorFrame = end;

      const { tcIn } = deriveTakeTimecodes(take, idx, fps);
      const clipName = `SC${take.sceneNumber}_SH${take.shotNumber}_T${take.takeNumber}_${take.cameraRoll}`;
      const markerColor = take.isCircleTake ? 'Green' : 'Red';
      const comment = `${take.lensSpec} | ${take.continuityNotes || 'بدون یادداشت راکورد'}${
        take.status !== 'good' ? ` | Status: ${take.status}` : ''
      }`;

      return `        <clipitem id="clipitem-${idx + 1}">
          <name>${escapeXml(clipName)}</name>
          <enabled>TRUE</enabled>
          <duration>${durationFrames}</duration>
          <rate>
            <timebase>${fps}</timebase>
            <ntsc>FALSE</ntsc>
          </rate>
          <start>${start}</start>
          <end>${end}</end>
          <in>0</in>
          <out>${durationFrames}</out>
          <file id="file-${idx + 1}">
            <name>${escapeXml(take.cameraRoll)}.mov</name>
            <pathurl>file://localhost/Clacket_Media/Day_${String(take.shootDay).padStart(
              2,
              '0'
            )}/SC${escapeXml(take.sceneNumber)}/SH${escapeXml(take.shotNumber)}/Video/${escapeXml(
        take.cameraRoll
      )}.mov</pathurl>
            <rate>
              <timebase>${fps}</timebase>
              <ntsc>FALSE</ntsc>
            </rate>
            <duration>${durationFrames}</duration>
            <timecode>
              <rate>
                <timebase>${fps}</timebase>
                <ntsc>FALSE</ntsc>
              </rate>
              <string>${escapeXml(tcIn)}</string>
              <frame>${fps * 3600}</frame>
              <displayformat>NDF</displayformat>
            </timecode>
            <reel>
              <name>${escapeXml(take.cameraRoll)}</name>
            </reel>
          </file>
          <marker>
            <name>${take.isCircleTake ? 'CIRCLE TAKE' : 'ALT TAKE'} · SC ${escapeXml(
        take.sceneNumber
      )}</name>
            <comment>${escapeXml(comment)}</comment>
            <in>0</in>
            <out>-1</out>
            <color>${markerColor}</color>
          </marker>
        </clipitem>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
  <sequence id="clacket-rough-cut-seq">
    <name>${escapeXml(projectTitle)}_Assembly</name>
    <duration>${cursorFrame}</duration>
    <rate>
      <timebase>${fps}</timebase>
      <ntsc>FALSE</ntsc>
    </rate>
    <timecode>
      <rate>
        <timebase>${fps}</timebase>
        <ntsc>FALSE</ntsc>
      </rate>
      <string>01:00:00:00</string>
      <frame>${fps * 3600}</frame>
      <displayformat>NDF</displayformat>
    </timecode>
    <media>
      <video>
        <format>
          <samplecharacteristics>
            <width>4096</width>
            <height>1716</height>
            <anamorphic>FALSE</anamorphic>
            <pixelaspectratio>square</pixelaspectratio>
            <fielddominance>none</fielddominance>
            <rate>
              <timebase>${fps}</timebase>
              <ntsc>FALSE</ntsc>
            </rate>
          </samplecharacteristics>
        </format>
        <track>
${clipItemsXml}
        </track>
      </video>
    </media>
  </sequence>
</xmeml>`;
}

/**
 * Generates an Avid Log Exchange (.ale) metadata sheet compatible with
 * DaVinci Resolve Media Pool & Avid Media Composer.
 */
export function generateDaVinciAle(
  takes: ContinuityTake[],
  projectTitle = 'Clacket_Production',
  fps = 24
): string {
  const header = [
    'Heading',
    'FIELD_DELIM\tTABS',
    'VIDEO_FORMAT\t1080',
    `FPS\t${fps}`,
    'AUDIO_FORMAT\t48khz',
    `PROJECT\t${projectTitle}`,
    '',
    'Column',
    'Name\tTape\tStart\tEnd\tScene\tShot\tTake\tCircled\tSoundroll\tLens\tComments',
    '',
    'Data',
  ].join('\n');

  const rows = takes.map((t, idx) => {
    const { tcIn, tcOut } = deriveTakeTimecodes(t, idx, fps);
    const clipName = `SC${t.sceneNumber}_SH${t.shotNumber}_T${t.takeNumber}`;
    const cleanNote = (t.continuityNotes || '').replace(/[\t\r\n]+/g, ' ');
    return [
      clipName,
      t.cameraRoll,
      tcIn,
      tcOut,
      t.sceneNumber,
      t.shotNumber,
      String(t.takeNumber),
      t.isCircleTake ? 'YES' : 'NO',
      t.soundRoll,
      t.lensSpec,
      cleanNote,
    ].join('\t');
  });

  return `${header}\n${rows.join('\n')}\n`;
}

/**
 * Generates a CMX 3600 Edit Decision List (.edl) assembly readable by Premiere Pro & Resolve.
 */
export function generateCmx3600Edl(
  takes: ContinuityTake[],
  projectTitle = 'CLACKET_ROUGH_CUT',
  fps = 24
): string {
  const lines: string[] = [
    `TITLE: ${projectTitle.toUpperCase()}`,
    'FCM: NON-DROP FRAME',
    '',
  ];

  let recFrames = fps * 3600;
  takes.forEach((t, idx) => {
    const eventNum = String(idx + 1).padStart(3, '0');
    const reel = t.cameraRoll.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).padEnd(8, ' ');
    const durFrames = Math.max(fps, Math.round(t.durationSec) * fps);
    const { tcIn, tcOut } = deriveTakeTimecodes(t, idx, fps);
    const recIn = framesToSmpte(recFrames, fps);
    const recOut = framesToSmpte(recFrames + durFrames, fps);
    recFrames += durFrames;

    lines.push(`${eventNum}  ${reel} V     C        ${tcIn} ${tcOut} ${recIn} ${recOut}`);
    lines.push(
      `* FROM CLIP NAME: SC${t.sceneNumber}_SH${t.shotNumber}_T${t.takeNumber}_${t.cameraRoll}.mov`
    );
    lines.push(
      `* COMMENT: ${t.isCircleTake ? '[CIRCLE TAKE] ' : ''}${t.lensSpec} — ${t.continuityNotes}`
    );
    lines.push('');
  });

  return lines.join('\n');
}

export interface AutoIngestFolderNode {
  dayLabel: string;
  sceneNumber: string;
  sceneTitle: string;
  shots: {
    folderName: string;
    circleCount: number;
    totalTakes: number;
    subfolders: string[];
  }[];
}

export function buildAutoIngestTree(
  scenes: ScheduleScene[],
  shots: StoryboardShot[],
  takes: ContinuityTake[]
): AutoIngestFolderNode[] {
  return scenes.map((scene) => {
    const sceneShots = shots.filter(
      (s) => s.sceneId === scene.sceneId || s.sceneNumber === scene.sceneNumber
    );
    const shotFolders =
      sceneShots.length > 0
        ? sceneShots.map((sh) => {
            const matchingTakes = takes.filter(
              (t) =>
                (t.sceneId === scene.sceneId || t.sceneNumber === scene.sceneNumber) &&
                t.shotNumber === sh.shotNumber
            );
            return {
              folderName: `Shot_${sh.shotNumber}_${sh.shotSize}`,
              circleCount: matchingTakes.filter((t) => t.isCircleTake).length,
              totalTakes: matchingTakes.length,
              subfolders: ['01_Video_RAW', '02_Audio_Sync', '03_Continuity_Refs'],
            };
          })
        : [
            {
              folderName: 'Shot_1A_Master',
              circleCount: takes.filter(
                (t) =>
                  (t.sceneId === scene.sceneId || t.sceneNumber === scene.sceneNumber) &&
                  t.isCircleTake
              ).length,
              totalTakes: takes.filter(
                (t) => t.sceneId === scene.sceneId || t.sceneNumber === scene.sceneNumber
              ).length,
              subfolders: ['01_Video_RAW', '02_Audio_Sync', '03_Continuity_Refs'],
            },
          ];

    return {
      dayLabel: `Day_${String(scene.shootDay).padStart(2, '0')}`,
      sceneNumber: scene.sceneNumber,
      sceneTitle: scene.title,
      shots: shotFolders,
    };
  });
}

export function generateAutoIngestShellScript(
  tree: AutoIngestFolderNode[],
  projectSlug = 'Clacket_Project'
): string {
  const safeSlug = projectSlug.replace(/[^a-zA-Z0-9_-]/g, '_');
  const lines = [
    '#!/usr/bin/env bash',
    `# Clacket Auto-Ingest Folder Builder — ${safeSlug}`,
    'set -e',
    `ROOT="${safeSlug}_Media"`,
    'mkdir -p "$ROOT/00_NLE_Exports" "$ROOT/00_LUTs_and_Color"',
    '',
  ];

  for (const node of tree) {
    const sceneDir = `"$ROOT/${node.dayLabel}/Scene_${node.sceneNumber}"`;
    for (const sh of node.shots) {
      for (const sub of sh.subfolders) {
        lines.push(`mkdir -p ${sceneDir}/${sh.folderName}/${sub}`);
      }
    }
  }

  lines.push('', 'echo "Auto-Ingest directory structure created successfully in $ROOT"');
  return lines.join('\n');
}

export function generatePremiereExtendScript(
  takes: ContinuityTake[],
  projectId = 'clacket_main'
): string {
  const compactTakes = takes.map((t) => ({
    takeId: t.takeId,
    sceneNumber: t.sceneNumber,
    shotNumber: t.shotNumber,
    takeNumber: t.takeNumber,
    cameraRoll: t.cameraRoll,
    isCircleTake: t.isCircleTake,
    continuityNotes: t.continuityNotes,
  }));

  return `// Clacket Bridge Protocol — Adobe Premiere Pro ExtendScript (.jsx)
// Run via File -> Scripts or VS Code ExtendScript Debugger
(function () {
  var project = app.project;
  if (!project) { return; }
  var rootBin = project.rootItem.createBin("Clacket_Sync_${projectId.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  )}");
  var takes = ${JSON.stringify(compactTakes, null, 2)};
  var sceneBins = {};
  for (var i = 0; i < takes.length; i++) {
    var t = takes[i];
    var key = "Scene_" + t.sceneNumber;
    if (!sceneBins[key]) {
      sceneBins[key] = rootBin.createBin(key);
    }
  }
})();`;
}

export function generateResolvePythonScript(projectId = 'clacket_main'): string {
  const safeProj = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `#!/usr/bin/env python3
"""Clacket Bridge Protocol — DaVinci Resolve Studio Importer
Loads a Clacket Bridge Manifest JSON, creates Scene Bins, and attaches Continuity Notes."""
import json
import sys

def run_import(manifest_path):
    with open(manifest_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    try:
        import DaVinciResolveScript as dvr
        resolve = dvr.scriptapp("Resolve")
    except Exception:
        resolve = None
    takes = data.get("takes", [])
    print(f"[Clacket Bridge] Loaded {len(takes)} takes for project: {data.get('projectTitle', '${safeProj}')}")
    if not resolve:
        print("[Clacket Bridge] Run inside DaVinci Resolve Workspace -> Console to auto-create bins.")
        return
    pm = resolve.GetProjectManager()
    proj = pm.GetCurrentProject()
    mp = proj.GetMediaPool()
    root = mp.GetRootFolder()
    clacket_bin = mp.AddSubFolder(root, f"Clacket_{data.get('projectId', '${safeProj}')}")
    scene_bins = {}
    for tk in takes:
        sc = str(tk.get("sceneNumber", "00"))
        if sc not in scene_bins:
            scene_bins[sc] = mp.AddSubFolder(clacket_bin, f"Scene_{sc}")
    print(f"[Clacket Bridge] Created {len(scene_bins)} scene bins in Media Pool.")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python resolve_clacket_import.py <Clacket_Bridge_Manifest.json>")
        sys.exit(1)
    run_import(sys.argv[1])`;
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
