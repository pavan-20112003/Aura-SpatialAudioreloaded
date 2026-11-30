import React, { useRef } from 'react';
import {
  ArrowRight,
  FolderOpen,
  Layers,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { AudioProject, ProcessedVersion, StorageEstimateInfo } from '../types/audio';
import { AudioUploader } from '../components/AudioUploader';
import { StorageIndicator } from '../components/StorageIndicator';
import { formatBytes, formatDateShort, formatSampleRate, formatTime } from '../utils/formatters';

interface HomeViewProps {
  projects: AudioProject[];
  allVersions: ProcessedVersion[];
  storageInfo: StorageEstimateInfo;
  isDecoding: boolean;
  activeProjectId: string | null;
  onUploadFile: (file: File) => Promise<void>;
  onLoadSample: () => Promise<void>;
  onOpenProject: (projectId: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onNavigate: (tab: 'library' | 'studio') => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  projects,
  allVersions,
  storageInfo,
  isDecoding,
  activeProjectId,
  onUploadFile,
  onLoadSample,
  onOpenProject,
  onDeleteProject,
  onNavigate,
}) => {
  const newProjInputRef = useRef<HTMLInputElement>(null);
  const latestProject = projects[0] ?? null;

  return (
    <div className="space-y-8">
      <input
        ref={newProjInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.webm"
        className="sr-only"
        aria-label="New project audio upload"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onUploadFile(f);
          e.target.value = '';
        }}
      />

      <AudioUploader
        isDecoding={isDecoding}
        onFileSelected={onUploadFile}
        onLoadSample={onLoadSample}
      />

      {/* Quick Actions */}
      <section aria-label="Quick actions" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => newProjInputRef.current?.click()}
          className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/60 px-4 py-3.5 text-left transition-colors min-h-[60px]"
        >
          <div className="flex items-center gap-3">
            <Plus className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
            <div>
              <span className="text-sm font-semibold text-slate-900 dark:text-white block">
                New Project
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Decode a local track
              </span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/60 px-4 py-3.5 text-left transition-colors min-h-[60px]"
        >
          <div className="flex items-center gap-3">
            <FolderOpen className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
            <div>
              <span className="text-sm font-semibold text-slate-900 dark:text-white block">
                Open Library
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {projects.length} {projects.length === 1 ? 'track' : 'tracks'} stored
              </span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={!latestProject && !activeProjectId}
          onClick={() => {
            if (activeProjectId) {
              onNavigate('studio');
            } else if (latestProject) {
              void onOpenProject(latestProject.id);
            }
          }}
          className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/60 disabled:opacity-45 px-4 py-3.5 text-left transition-colors min-h-[60px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Layers className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="text-sm font-semibold text-slate-900 dark:text-white block">
                Continue Session
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate block">
                {latestProject ? latestProject.title : 'No previous session'}
              </span>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        </button>
      </section>

      {/* Recent Projects */}
      <section aria-labelledby="recent-projects-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-projects-heading" className="text-base font-semibold text-slate-900 dark:text-white">
            Recent Projects
          </h2>
          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              View all in Library
            </button>
          )}
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No audio projects stored yet. Upload an audio file above or load the sample studio track to start mastering.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 divide-y divide-slate-200 dark:divide-slate-800/80 overflow-hidden">
            {projects.slice(0, 6).map((project) => {
              const versions = allVersions.filter((v) => v.projectId === project.id);
              const renderedCount = versions.filter((v) => Boolean(v.renderedBlobKey)).length;
              return (
                <div
                  key={project.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/25 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {project.title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{formatTime(project.duration)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(project.fileSize)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.format}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatSampleRate(project.sampleRate)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateShort(project.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-blue-600 dark:text-blue-400">
                        {versions.length} {versions.length === 1 ? 'version' : 'versions'}
                        {renderedCount > 0 ? ` (${renderedCount} exported)` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onOpenProject(project.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors min-h-[38px] whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      Open in Studio
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteProject(project.id)}
                      aria-label={`Delete project ${project.title}`}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-500 hover:border-rose-500/40 transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <StorageIndicator storageInfo={storageInfo} />
    </div>
  );
};
