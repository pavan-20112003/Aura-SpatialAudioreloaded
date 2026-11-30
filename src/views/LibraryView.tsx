import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Layers,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AudioProject, ProcessedVersion, StorageEstimateInfo } from '../types/audio';
import { StorageIndicator } from '../components/StorageIndicator';
import { formatBytes, formatDateShort, formatSampleRate, formatTime } from '../utils/formatters';

interface LibraryViewProps {
  projects: AudioProject[];
  allVersions: ProcessedVersion[];
  storageInfo: StorageEstimateInfo;
  onOpenProject: (projectId: string) => Promise<void>;
  onRenameProject: (project: AudioProject, title: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onDownloadOriginal: (project: AudioProject) => Promise<void>;
  onLoadVersionAndOpen: (projectId: string, version: ProcessedVersion) => Promise<void>;
  onDeleteVersion: (version: ProcessedVersion) => Promise<void>;
  onDownloadRenderedVersion: (version: ProcessedVersion) => Promise<void>;
  onNavigateHome: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  projects,
  allVersions,
  storageInfo,
  onOpenProject,
  onRenameProject,
  onDeleteProject,
  onDownloadOriginal,
  onLoadVersionAndOpen,
  onDeleteVersion,
  onDownloadRenderedVersion,
  onNavigateHome,
}) => {
  const [query, setQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<string>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const formats = useMemo(() => {
    const set = new Set(projects.map((p) => p.format));
    return ['ALL', ...Array.from(set)];
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (formatFilter !== 'ALL' && p.format !== formatFilter) return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.fileName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [projects, query, formatFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            Audio Library
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Originals are stored unmodified alongside every processed version in local IndexedDB.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateHome}
          className="self-start sm:self-auto rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white transition-colors min-h-[40px]"
        >
          Upload New Audio
        </button>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects by title or filename..."
            aria-label="Search audio library"
            className="w-full rounded-xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {formats.map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormatFilter(fmt)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                formatFilter === fmt
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800 p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {projects.length === 0
              ? 'Your local audio library is empty.'
              : 'No projects match your current search or format filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((project) => {
            const versions = allVersions.filter((v) => v.projectId === project.id);
            const isEditing = editingId === project.id;
            const isConfirmingDelete = confirmDeleteId === project.id;

            return (
              <div
                key={project.id}
                className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void onRenameProject(project, draftTitle);
                          setEditingId(null);
                        }}
                        className="flex items-center gap-2 max-w-md"
                      >
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          aria-label={`Rename ${project.title}`}
                          autoFocus
                          className="flex-1 rounded-lg bg-slate-50 dark:bg-[#080b14] border border-blue-500 px-3 py-1.5 text-sm text-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          aria-label="Confirm rename"
                          className="p-2 rounded-lg bg-blue-600 text-white"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                          {project.title}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(project.id);
                            setDraftTitle(project.title);
                          }}
                          aria-label={`Rename project ${project.title}`}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{project.fileName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTime(project.duration)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(project.fileSize)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.format}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatSampleRate(project.sampleRate)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.channels}ch</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateShort(project.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onOpenProject(project.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition-colors min-h-[38px]"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Open in Studio
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDownloadOriginal(project)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Original
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteProject(project.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-2 text-xs font-semibold text-white min-h-[38px]"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 min-h-[38px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(project.id)}
                        aria-label={`Delete project ${project.title}`}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-500 hover:border-rose-500/40 min-h-[38px] min-w-[38px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Associated Processed Versions */}
                {versions.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                      <Layers className="w-3.5 h-3.5 text-violet-500" />
                      <span>Processed Versions ({versions.length})</span>
                    </div>
                    <div className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                      {versions.map((ver) => (
                        <div
                          key={ver.id}
                          className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {ver.name}
                            </span>
                            <span className="ml-2 text-slate-500 dark:text-slate-400 tabular-nums">
                              · Mono {ver.monoCompatibilityScore}%
                              {ver.renderedSize ? ` · Cached ${formatBytes(ver.renderedSize)}` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void onLoadVersionAndOpen(project.id, ver)}
                              className="text-blue-600 dark:text-blue-400 hover:underline font-medium px-2 py-1"
                            >
                              Load
                            </button>
                            {ver.renderedBlobKey && (
                              <button
                                type="button"
                                onClick={() => void onDownloadRenderedVersion(ver)}
                                className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium px-2 py-1"
                              >
                                Download {ver.renderedFormat?.toUpperCase()}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void onDeleteVersion(ver)}
                              aria-label={`Delete version ${ver.name}`}
                              className="text-slate-400 hover:text-rose-500 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <StorageIndicator storageInfo={storageInfo} />
    </div>
  );
};
