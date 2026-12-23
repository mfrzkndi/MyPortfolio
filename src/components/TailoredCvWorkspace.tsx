import { Plus, Trash2 } from 'lucide-react';
import type { Language } from '../i18n/translations';
import type { CoverLetterDraft, TailoredCvData } from '../types/coverLetter';
import type { SiteProfile } from '../types/portfolio';
import {
  buildContactHeaderSegments,
  formatHeaderLocation,
} from '../utils/coverLetterExporter';
import { stripMarkdownLinks } from '../utils/richLinks';
import { TAILORED_CV_LABELS } from '../utils/tailoredCvExporter';

interface TailoredCvWorkspaceProps {
  draft: CoverLetterDraft;
  cv: TailoredCvData;
  siteProfile: SiteProfile;
  editMode: boolean;
  lang: Language;
  inputCls: string;
  onChangeCv: (nextCv: TailoredCvData) => void;
}

export function TailoredCvWorkspace({
  draft,
  cv,
  siteProfile,
  editMode,
  lang,
  inputCls,
  onChangeCv,
}: TailoredCvWorkspaceProps) {
  const labels = TAILORED_CV_LABELS[draft.detectedLanguage];
  const applicant = (draft.applicantName || siteProfile.fullName).trim();
  const locationText = formatHeaderLocation(siteProfile, draft.detectedLanguage);
  const contactSegments = buildContactHeaderSegments(siteProfile, { locationText });

  if (editMode) {
    return (
      <div className="p-6 space-y-5">
        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {lang === 'id' ? 'Headline Posisi Target (ATS)' : 'Target Role Headline (ATS)'}
          </span>
          <input
            type="text"
            value={cv.targetRoleHeadline}
            onChange={(e) => onChangeCv({ ...cv, targetRoleHeadline: e.target.value })}
            className={inputCls}
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {lang === 'id' ? 'Ringkasan Profesional' : 'Professional Summary'}
          </span>
          <textarea
            rows={4}
            value={cv.professionalSummary}
            onChange={(e) => onChangeCv({ ...cv, professionalSummary: e.target.value })}
            className={inputCls}
          />
        </label>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {lang === 'id'
              ? 'Kata Kunci ATS (pisahkan dengan koma)'
              : 'ATS Keywords (comma-separated)'}
          </span>
          <input
            type="text"
            value={cv.atsKeywords.join(', ')}
            onChange={(e) =>
              onChangeCv({
                ...cv,
                atsKeywords: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            className={inputCls}
          />
        </label>

        {/* Experiences Editor */}
        <div className="space-y-3">
          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
            {lang === 'id' ? 'Pengalaman Kerja' : 'Work Experience'}
          </span>
          {cv.experiences.map((exp, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={exp.title}
                  onChange={(e) => {
                    const next = [...cv.experiences];
                    next[idx] = { ...exp, title: e.target.value };
                    onChangeCv({ ...cv, experiences: next });
                  }}
                  placeholder={lang === 'id' ? 'Jabatan' : 'Job Title'}
                  className={inputCls}
                />
                <input
                  type="text"
                  value={exp.period}
                  onChange={(e) => {
                    const next = [...cv.experiences];
                    next[idx] = { ...exp, period: e.target.value };
                    onChangeCv({ ...cv, experiences: next });
                  }}
                  placeholder={lang === 'id' ? 'Periode' : 'Period'}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={exp.subtitle}
                  onChange={(e) => {
                    const next = [...cv.experiences];
                    next[idx] = { ...exp, subtitle: e.target.value };
                    onChangeCv({ ...cv, experiences: next });
                  }}
                  placeholder={lang === 'id' ? 'Perusahaan / Organisasi' : 'Company / Organization'}
                  className={inputCls}
                />
                <input
                  type="text"
                  value={exp.location}
                  onChange={(e) => {
                    const next = [...cv.experiences];
                    next[idx] = { ...exp, location: e.target.value };
                    onChangeCv({ ...cv, experiences: next });
                  }}
                  placeholder={lang === 'id' ? 'Lokasi' : 'Location'}
                  className={inputCls}
                />
              </div>
              <textarea
                rows={4}
                value={exp.bullets.join('\n')}
                onChange={(e) => {
                  const next = [...cv.experiences];
                  next[idx] = {
                    ...exp,
                    bullets: e.target.value.split('\n'),
                  };
                  onChangeCv({ ...cv, experiences: next });
                }}
                placeholder={
                  lang === 'id'
                    ? 'Satu poin pencapaian per baris...'
                    : 'One achievement bullet per line...'
                }
                className={inputCls}
              />
            </div>
          ))}
        </div>

        {/* Projects Editor */}
        <div className="space-y-3">
          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
            {lang === 'id'
              ? 'Proyek & Inisiatif Relevan'
              : 'Relevant Projects & Initiatives'}
          </span>
          {cv.projects.map((proj, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? `Proyek ${idx + 1}` : `Project ${idx + 1}`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCv({
                      ...cv,
                      projects: cv.projects.filter((_, i) => i !== idx),
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>{lang === 'id' ? 'Hapus' : 'Remove'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={proj.title}
                  onChange={(e) => {
                    const next = [...cv.projects];
                    next[idx] = { ...proj, title: e.target.value };
                    onChangeCv({ ...cv, projects: next });
                  }}
                  placeholder={lang === 'id' ? 'Judul Proyek' : 'Project Title'}
                  className={inputCls}
                />
                <input
                  type="text"
                  value={proj.period}
                  onChange={(e) => {
                    const next = [...cv.projects];
                    next[idx] = { ...proj, period: e.target.value };
                    onChangeCv({ ...cv, projects: next });
                  }}
                  placeholder={lang === 'id' ? 'Periode' : 'Period'}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={proj.organization}
                  onChange={(e) => {
                    const next = [...cv.projects];
                    next[idx] = { ...proj, organization: e.target.value };
                    onChangeCv({ ...cv, projects: next });
                  }}
                  placeholder={lang === 'id' ? 'Organisasi' : 'Organization'}
                  className={inputCls}
                />
                <input
                  type="text"
                  value={proj.impactMetric}
                  onChange={(e) => {
                    const next = [...cv.projects];
                    next[idx] = { ...proj, impactMetric: e.target.value };
                    onChangeCv({ ...cv, projects: next });
                  }}
                  placeholder={lang === 'id' ? 'Dampak / Metrik' : 'Impact Metric'}
                  className={inputCls}
                />
              </div>
              <textarea
                rows={2}
                value={proj.summary}
                onChange={(e) => {
                  const next = [...cv.projects];
                  next[idx] = { ...proj, summary: e.target.value };
                  onChangeCv({ ...cv, projects: next });
                }}
                placeholder={lang === 'id' ? 'Ringkasan hasil proyek...' : 'Project outcome summary...'}
                className={inputCls}
              />
              <input
                type="text"
                value={proj.tools.join(', ')}
                onChange={(e) => {
                  const next = [...cv.projects];
                  next[idx] = {
                    ...proj,
                    tools: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  };
                  onChangeCv({ ...cv, projects: next });
                }}
                placeholder={lang === 'id' ? 'Perangkat (pisah koma)' : 'Tools (comma-separated)'}
                className={inputCls}
              />
            </div>
          ))}
        </div>

        {/* Skill Groups Editor */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'id' ? 'Kelompok Keahlian (ATS)' : 'Skill Groups (ATS)'}
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeCv({
                  ...cv,
                  skillGroups: [
                    ...cv.skillGroups,
                    { category: lang === 'id' ? 'Kategori Baru' : 'New Category', items: [] },
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              <span>{lang === 'id' ? 'Tambah Kelompok' : 'Add Group'}</span>
            </button>
          </div>
          {cv.skillGroups.map((sg, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                value={sg.category}
                onChange={(e) => {
                  const next = [...cv.skillGroups];
                  next[idx] = { ...sg, category: e.target.value };
                  onChangeCv({ ...cv, skillGroups: next });
                }}
                placeholder={lang === 'id' ? 'Kategori' : 'Category'}
                className={`${inputCls} sm:col-span-4`}
              />
              <input
                type="text"
                value={sg.items.join(', ')}
                onChange={(e) => {
                  const next = [...cv.skillGroups];
                  next[idx] = {
                    ...sg,
                    items: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  };
                  onChangeCv({ ...cv, skillGroups: next });
                }}
                placeholder={lang === 'id' ? 'Pisahkan koma...' : 'Comma-separated skills...'}
                className={`${inputCls} sm:col-span-7`}
              />
              <button
                type="button"
                aria-label={lang === 'id' ? 'Hapus kelompok' : 'Remove group'}
                onClick={() =>
                  onChangeCv({
                    ...cv,
                    skillGroups: cv.skillGroups.filter((_, i) => i !== idx),
                  })
                }
                className="sm:col-span-1 inline-flex items-center justify-center p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {lang === 'id' ? 'Bahasa' : 'Languages'}
          </span>
          <input
            type="text"
            value={cv.languagesText}
            onChange={(e) => onChangeCv({ ...cv, languagesText: e.target.value })}
            className={inputCls}
          />
        </label>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 bg-slate-100/80 dark:bg-slate-950/70">
      <article className="bg-white text-slate-900 rounded-xl shadow-sm border border-slate-200 p-7 sm:p-11 font-sans text-[12.5px] leading-[1.45] max-w-[760px] mx-auto space-y-4">
        {/* ATS Single-Column Header */}
        <header className="pb-2.5 border-b-2 border-slate-900 space-y-0.5">
          <h3 className="text-[20px] font-bold tracking-tight text-slate-900 uppercase">
            {applicant}
          </h3>
          {cv.targetRoleHeadline && (
            <p className="text-[13px] font-medium text-slate-700">{cv.targetRoleHeadline}</p>
          )}
          {contactSegments.length > 0 && (
            <p className="text-[11px] text-slate-600 pt-0.5 flex flex-wrap gap-x-1.5 gap-y-0.5">
              {contactSegments.map((seg, idx) => (
                <span key={`${seg.text}-${idx}`}>
                  {idx > 0 && <span className="mr-1.5 text-slate-400">|</span>}
                  {seg.href ? (
                    <a
                      href={seg.href}
                      target={seg.href.startsWith('mailto:') ? undefined : '_blank'}
                      rel={seg.href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                      className="text-slate-600 hover:text-slate-900 hover:underline"
                    >
                      {seg.text}
                    </a>
                  ) : (
                    seg.text
                  )}
                </span>
              ))}
            </p>
          )}
        </header>

        {/* Professional Summary */}
        {cv.professionalSummary.trim() && (
          <section className="space-y-1.5">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.summary}
            </h4>
            <p className="text-slate-800">{stripMarkdownLinks(cv.professionalSummary)}</p>
          </section>
        )}

        {/* Work Experience */}
        {cv.experiences.length > 0 && (
          <section className="space-y-2.5">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.experience}
            </h4>
            {cv.experiences.map((exp, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-slate-900 text-[12.5px]">{exp.title}</p>
                  {exp.period && <span className="text-[11px] text-slate-600">{exp.period}</span>}
                </div>
                {(exp.subtitle || exp.location) && (
                  <p className="text-[11.5px] italic text-slate-600">
                    {[exp.subtitle, exp.location].filter(Boolean).join('  |  ')}
                  </p>
                )}
                {exp.bullets.filter((b) => b.trim()).length > 0 && (
                  <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                    {exp.bullets
                      .filter((b) => b.trim())
                      .map((b, bIdx) => (
                        <li key={bIdx}>{stripMarkdownLinks(b.replace(/^[-•*]\s*/, ''))}</li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Selected Relevant Projects */}
        {cv.projects.length > 0 && (
          <section className="space-y-2">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.projects}
            </h4>
            {cv.projects.map((proj, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-slate-900">{proj.title}</p>
                  {proj.period && <span className="text-[11px] text-slate-600">{proj.period}</span>}
                </div>
                <p className="text-[11px] italic text-slate-600">
                  {[
                    proj.organization,
                    proj.category,
                    proj.impactMetric ? `${labels.impactPrefix}: ${proj.impactMetric}` : '',
                  ]
                    .filter(Boolean)
                    .join('  |  ')}
                </p>
                <ul className="list-disc pl-5 space-y-0.5 text-slate-800">
                  {proj.summary.trim() && <li>{stripMarkdownLinks(proj.summary)}</li>}
                  {proj.tools.length > 0 && (
                    <li>
                      <span className="font-medium">{labels.toolsPrefix}:</span>{' '}
                      {proj.tools.join(', ')}
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </section>
        )}

        {/* Education */}
        {cv.educations.length > 0 && (
          <section className="space-y-1.5">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.education}
            </h4>
            {cv.educations.map((edu, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-slate-900">{edu.title}</p>
                  {edu.period && <span className="text-[11px] text-slate-600">{edu.period}</span>}
                </div>
                <p className="text-[11.5px] text-slate-700">
                  {[edu.subtitle, edu.location, edu.details].filter(Boolean).join('  |  ')}
                </p>
              </div>
            ))}
          </section>
        )}

        {/* Certifications */}
        {cv.certifications.length > 0 && (
          <section className="space-y-1.5">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.certifications}
            </h4>
            {cv.certifications.map((cert, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-slate-900">{cert.title}</p>
                  {cert.period && <span className="text-[11px] text-slate-600">{cert.period}</span>}
                </div>
                {(cert.subtitle || cert.location) && (
                  <p className="text-[11px] italic text-slate-600">
                    {[cert.subtitle, cert.location].filter(Boolean).join('  |  ')}
                  </p>
                )}
                {cert.details.trim() && (
                  <p className="text-[11.5px] text-slate-700">{stripMarkdownLinks(cert.details)}</p>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Achievements */}
        {cv.achievements.length > 0 && (
          <section className="space-y-1.5">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.achievements}
            </h4>
            {cv.achievements.map((ach, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-slate-900">{ach.title}</p>
                  {ach.period && <span className="text-[11px] text-slate-600">{ach.period}</span>}
                </div>
                {(ach.subtitle || ach.location) && (
                  <p className="text-[11px] italic text-slate-600">
                    {[ach.subtitle, ach.location].filter(Boolean).join('  |  ')}
                  </p>
                )}
                {ach.details.trim() && (
                  <p className="text-[11.5px] text-slate-700">{stripMarkdownLinks(ach.details)}</p>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Training */}
        {cv.trainings.length > 0 && (
          <section className="space-y-1">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.training}
            </h4>
            {cv.trainings.map((trn, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-slate-900">
                    {trn.subtitle ? `${trn.title} - ${trn.subtitle}` : trn.title}
                  </p>
                  {trn.period && <span className="text-[11px] text-slate-600">{trn.period}</span>}
                </div>
                {trn.details.trim() && (
                  <p className="text-[11px] text-slate-600">{stripMarkdownLinks(trn.details)}</p>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Skills & Languages */}
        {(cv.skillGroups.length > 0 || cv.languagesText.trim()) && (
          <section className="space-y-1">
            <h4 className="text-[11.5px] font-bold tracking-wide text-slate-900 border-b border-slate-400 pb-0.5">
              {labels.skills}
            </h4>
            {cv.skillGroups.map((sg, idx) =>
              sg.category && sg.items.length > 0 ? (
                <p key={idx} className="text-slate-800">
                  <strong className="font-semibold text-slate-900">{sg.category}:</strong>{' '}
                  {sg.items.join(', ')}
                </p>
              ) : null,
            )}
            {cv.languagesText.trim() && (
              <p className="text-slate-800">
                <strong className="font-semibold text-slate-900">{labels.languages}:</strong>{' '}
                {cv.languagesText}
              </p>
            )}
          </section>
        )}
      </article>
    </div>
  );
}
