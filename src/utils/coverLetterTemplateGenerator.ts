import type {
  CoverLetterDraft,
  CoverLetterMatchItem,
  CoverLetterOutputLang,
  CoverLetterPortfolioContext,
  CoverLetterTone,
} from '../types/coverLetter';

export interface TemplateGenerationInput {
  jobRequirement: string;
  targetRole?: string;
  companyName?: string;
  hiringManager?: string;
  outputLanguage: CoverLetterOutputLang;
  tone: CoverLetterTone;
  customNotes?: string;
  portfolioContext: CoverLetterPortfolioContext;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your', 'you', 'are',
  'our', 'into', 'more', 'than', 'able', 'work', 'team', 'years', 'experience', 'role', 'skills',
  'dan', 'yang', 'untuk', 'dengan', 'dalam', 'pada', 'dari', 'atau', 'akan', 'memiliki', 'bisa',
  'dapat', 'kerja', 'tim', 'tahun', 'pengalaman', 'posisi', 'kualifikasi', 'tanggung', 'jawab',
  'serta', 'secara', 'melalui', 'sebagai', 'baik', 'minimal', 'diutamakan',
]);

function detectLetterLanguage(
  jobRequirement: string,
  requested: CoverLetterOutputLang,
): 'id' | 'en' {
  if (requested === 'id' || requested === 'en') return requested;
  const lower = jobRequirement.toLowerCase();
  const idHits = (
    lower.match(
      /\b(dan|yang|untuk|dengan|kualifikasi|tanggung|jawab|pengalaman|perusahaan|kemampuan|diutamakan|lamaran|lowongan|menguasai|berpengalaman|minimal)\b/g,
    ) || []
  ).length;
  const enHits = (
    lower.match(
      /\b(the|and|with|requirements|responsibilities|experience|qualifications|skills|preferred|company|ability|strong|proficient|looking)\b/g,
    ) || []
  ).length;
  return enHits > idHits ? 'en' : 'id';
}

function extractKeywords(text: string): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9+.#/\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return Array.from(new Set(tokens));
}

function inferRole(jobRequirement: string, explicitRole?: string, fallbackRole?: string): string {
  if (explicitRole && explicitRole.trim()) return explicitRole.trim();
  const match = jobRequirement.match(
    /(?:role|position|job title|posisi|jabatan|lowongan)\s*[:\-]\s*([^\n,;|]{3,80})/i,
  );
  if (match?.[1]) return match[1].trim();

  const firstLine = jobRequirement
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length >= 4 && l.length <= 72);
  if (firstLine && !/[.:]$/.test(firstLine)) {
    return firstLine;
  }
  return fallbackRole?.trim() || 'Operations Research & Data Analytics';
}

function inferCompany(
  jobRequirement: string,
  explicitCompany?: string,
  lang: 'id' | 'en' = 'id',
): string {
  if (explicitCompany && explicitCompany.trim()) return explicitCompany.trim();
  const labelMatch = jobRequirement.match(
    /(?:company|organization|perusahaan|instansi)\s*[:\-]\s*([^\n,;|]{2,80})/i,
  );
  if (labelMatch?.[1]) return labelMatch[1].trim();

  const ptMatch = jobRequirement.match(/\b(PT\s+[A-Z][A-Za-z0-9.&'\s-]{2,50})/);
  if (ptMatch?.[1]) return ptMatch[1].trim();

  return lang === 'en' ? 'Hiring Organization' : 'Perusahaan Tujuan';
}

function formatDate(lang: 'id' | 'en'): string {
  return new Date().toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function scoreTextOverlap(text: string, reqKeywords: string[]): string[] {
  const lower = text.toLowerCase();
  return reqKeywords.filter((kw) => lower.includes(kw));
}

export function generateTemplateCoverLetter(
  input: TemplateGenerationInput,
): CoverLetterDraft {
  const lang = detectLetterLanguage(input.jobRequirement, input.outputLanguage);
  const ctx = input.portfolioContext;
  const detectedRole = inferRole(input.jobRequirement, input.targetRole, ctx.roleTitle);
  const detectedCompany = inferCompany(input.jobRequirement, input.companyName, lang);

  const reqKeywords = extractKeywords(
    `${input.jobRequirement} ${input.targetRole || ''} ${input.customNotes || ''}`,
  );

  // Score projects by keyword overlap
  const scoredProjects = ctx.projects.map((project, idx) => {
    const corpus = [
      project.title,
      project.category,
      project.summary,
      project.description,
      project.impactMetric,
      project.tools.join(' '),
    ].join(' ');
    const hits = scoreTextOverlap(corpus, reqKeywords);
    return { project, hits, score: hits.length * 10 - idx };
  });
  scoredProjects.sort((a, b) => b.score - a.score);
  const selectedProjects = scoredProjects.slice(0, 3).map((s) => s.project);

  // Collect matching skills & tools
  const allCandidateTools = Array.from(
    new Set([
      ...ctx.projects.flatMap((p) => p.tools),
      ...ctx.skills.flatMap((s) =>
        s.details
          .split(/[\n,·]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ]),
  );

  const matchedTools = allCandidateTools.filter((tool) => {
    const lowerTool = tool.toLowerCase();
    return reqKeywords.some((kw) => lowerTool.includes(kw) || kw.includes(lowerTool));
  });
  const highlightedTools = (
    matchedTools.length > 0 ? matchedTools : allCandidateTools
  ).slice(0, 6);

  // Compute transparent alignment score
  const combinedPortfolioCorpus = [
    ctx.roleTitle,
    ctx.headline,
    ctx.summary,
    ...ctx.projects.map((p) => `${p.title} ${p.summary} ${p.tools.join(' ')}`),
    ...ctx.experiences.map((e) => `${e.title} ${e.details}`),
    ...ctx.certifications.map((c) => `${c.title} ${c.details}`),
    ...ctx.skills.map((s) => `${s.title} ${s.details}`),
  ]
    .join(' ')
    .toLowerCase();

  const coveredKeywords = reqKeywords.filter((kw) => combinedPortfolioCorpus.includes(kw));
  const coverageRatio =
    reqKeywords.length > 0 ? coveredKeywords.length / Math.min(reqKeywords.length, 18) : 0.6;
  const matchScore = Math.max(66, Math.min(94, Math.round(62 + coverageRatio * 32)));

  // Build requirement -> evidence highlights
  const matchedHighlights: CoverLetterMatchItem[] = [];
  if (ctx.experiences[0]) {
    matchedHighlights.push({
      requirement:
        lang === 'en'
          ? `Relevant domain experience for ${detectedRole}`
          : `Pengalaman kerja relevan untuk posisi ${detectedRole}`,
      portfolioEvidence: `${ctx.experiences[0].title} — ${ctx.experiences[0].subtitle} (${ctx.experiences[0].period})`,
    });
  }
  selectedProjects.slice(0, 2).forEach((proj) => {
    matchedHighlights.push({
      requirement:
        proj.tools.length > 0
          ? `${proj.category} (${proj.tools.slice(0, 3).join(', ')})`
          : proj.category,
      portfolioEvidence: proj.impactMetric
        ? `${proj.title} — ${proj.impactMetric}`
        : proj.title,
    });
  });
  if (ctx.certifications[0]) {
    matchedHighlights.push({
      requirement:
        lang === 'en'
          ? 'Operational compliance & industry credentials'
          : 'Sertifikasi & standar kompetensi operasional',
      portfolioEvidence: `${ctx.certifications[0].title} (${ctx.certifications[0].subtitle})`,
    });
  }

  const primaryExp = ctx.experiences[0];
  const primaryEdu = ctx.educations[0];
  const primaryCert = ctx.certifications[0];
  const recipientLead =
    input.hiringManager?.trim() || (lang === 'en' ? 'Hiring Team' : 'Tim Rekrutmen');

  const projectNames = selectedProjects.map((p) => p.title);
  const firstProj = selectedProjects[0];
  const secondProj = selectedProjects[1];
  const toolsText = highlightedTools.join(', ') || 'SQL, Power BI, Python';

  const toneOpeningId =
    input.tone === 'executive'
      ? `Dengan rekam jejak strategis dalam riset operasi dan analitik data operasional, saya mengajukan lamaran untuk posisi ${detectedRole} di ${detectedCompany}. Berbekal pengalaman memimpin inisiatif berbasis data serta latar belakang ${primaryEdu ? `${primaryEdu.title} (${primaryEdu.subtitle})` : 'Teknik Industri'}, saya siap berkontribusi langsung dalam mendorong efisiensi dan ketepatan pengambilan keputusan bisnis.`
      : input.tone === 'technical'
        ? `Melalui surat ini, saya menyampaikan ketertarikan untuk bergabung sebagai ${detectedRole} di ${detectedCompany}. Sebagai praktisi ${ctx.roleTitle || 'Operations Research & Data Analytics'} dengan penguasaan teknis pada ${toolsText}, saya terbiasa merancang sistem analitik, optimasi operasional, dan otomasi pelaporan berbasis data lapangan.`
        : `Dengan hormat, saya mengajukan lamaran untuk posisi ${detectedRole} di ${detectedCompany}. Sebagai lulusan ${primaryEdu ? `${primaryEdu.title} dari ${primaryEdu.subtitle}` : 'Teknik Industri'} dengan pengalaman di bidang riset operasi dan analitik data, saya memiliki kesiapan untuk mendukung target operasional dan transformasi berbasis data di tim Anda.`;

  const toneOpeningEn =
    input.tone === 'executive'
      ? `With a proven track record translating complex operational datasets into measurable efficiency gains, I am pleased to apply for the ${detectedRole} role at ${detectedCompany}. Combining cross-functional project delivery with a background in ${primaryEdu ? `${primaryEdu.title} (${primaryEdu.subtitle})` : 'Industrial Engineering'}, I am ready to drive high-impact optimization initiatives across your organization.`
      : input.tone === 'technical'
        ? `I am writing to express my strong interest in the ${detectedRole} position at ${detectedCompany}. As an ${ctx.roleTitle || 'Operations Research & Data Analytics Specialist'} proficient in ${toolsText}, I specialize in building analytical pipelines, real-time dispatch optimization models, and automated operational reporting systems.`
        : `I am excited to submit my application for the ${detectedRole} position at ${detectedCompany}. Holding a degree in ${primaryEdu ? `${primaryEdu.title} from ${primaryEdu.subtitle}` : 'Industrial Engineering'} alongside hands-on experience in operations research and analytics, I am eager to bring structured problem-solving and data-driven execution to your team.`;

  const body1Id = primaryExp
    ? `Selama berkarya sebagai ${primaryExp.title} di ${primaryExp.subtitle} (${primaryExp.period}), saya berkolaborasi lintas fungsi bersama tim Operations, Engineering, dan Plant untuk mengoptimalkan produktivitas serta keselamatan operasi.${firstProj ? ` Salah satu inisiatif utama saya adalah ${firstProj.title}${firstProj.impactMetric ? ` dengan hasil ${firstProj.impactMetric}` : ''}, di mana ${firstProj.summary}` : ''}`
    : firstProj
      ? `Dalam pengalaman proyek saya pada ${firstProj.title} (${firstProj.organization}), saya merancang dan mengimplementasikan solusi menggunakan ${firstProj.tools.join(', ')}. ${firstProj.summary}`
      : ctx.summary;

  const body1En = primaryExp
    ? `In my role as ${primaryExp.title} at ${primaryExp.subtitle} (${primaryExp.period}), I have collaborated across Operations, Engineering, and Plant teams to improve fleet productivity and operational governance.${firstProj ? ` Notably, on ${firstProj.title}${firstProj.impactMetric ? ` (${firstProj.impactMetric})` : ''}, ${firstProj.summary}` : ''}`
    : firstProj
      ? `Through my work on ${firstProj.title} at ${firstProj.organization}, I utilized ${firstProj.tools.join(', ')} to deliver measurable operational improvements. ${firstProj.summary}`
      : ctx.summary;

  const body2Id = [
    secondProj
      ? `Selain itu, melalui proyek ${secondProj.title}, saya memadukan pemodelan analitik dan perangkat ${toolsText} untuk menghasilkan solusi yang terukur dan aplikatif.`
      : `Dari sisi kapabilitas teknis, saya terbiasa memanfaatkan ${toolsText} untuk mengolah data mentah menjadi wawasan operasional yang siap ditindaklanjuti.`,
    primaryCert
      ? `Kesiapan saya di lapangan juga diperkuat dengan sertifikasi resmi ${primaryCert.title} dari ${primaryCert.subtitle}.`
      : '',
    input.customNotes?.trim() ? input.customNotes.trim() : '',
  ]
    .filter(Boolean)
    .join(' ');

  const body2En = [
    secondProj
      ? `Furthermore, through ${secondProj.title}, I applied ${toolsText} to translate raw operational telemetry into actionable engineering and safety improvements.`
      : `Technically, I bring hands-on fluency in ${toolsText} to build reliable analytics workflows and executive dashboards.`,
    primaryCert
      ? `My operational readiness is also backed by ${primaryCert.title} issued by ${primaryCert.subtitle}.`
      : '',
    input.customNotes?.trim() ? input.customNotes.trim() : '',
  ]
    .filter(Boolean)
    .join(' ');

  const closingId = `Saya sangat antusias untuk mendiskusikan bagaimana kombinasi pengalaman riset operasi, analitik data, dan rekam jejak proyek saya dapat memberikan nilai tambah bagi ${detectedCompany}. Terima kasih atas waktu dan pertimbangan Bapak/Ibu.`;
  const closingEn = `I would welcome the opportunity to discuss how my operations research background, analytical toolkit, and hands-on project delivery align with ${detectedCompany}'s goals. Thank you very much for your time and consideration.`;

  return {
    detectedRole,
    detectedCompany,
    detectedLanguage: lang,
    matchScore,
    agentSummary:
      lang === 'en'
        ? `Generated offline via Portfolio Template Mode using ${coveredKeywords.length} matched requirement terms and ${projectNames.length} relevant portfolio projects.`
        : `Disusun otomatis melalui Mode Template Portofolio berdasarkan ${coveredKeywords.length} kata kunci lowongan yang cocok dan ${projectNames.length} proyek portofolio relevan.`,
    matchedHighlights: matchedHighlights.slice(0, 4),
    selectedProjectTitles: projectNames,
    subjectLine:
      lang === 'en'
        ? `Application for ${detectedRole} - ${ctx.fullName}`
        : `Lamaran Pekerjaan - ${detectedRole} (${ctx.fullName})`,
    dateLine: formatDate(lang),
    recipientLines: [recipientLead, detectedCompany].filter(Boolean),
    salutation:
      lang === 'en'
        ? `Dear ${recipientLead},`
        : `Yth. ${recipientLead} ${detectedCompany},`,
    openingParagraph: lang === 'en' ? toneOpeningEn : toneOpeningId,
    bodyParagraphs: [
      lang === 'en' ? body1En : body1Id,
      lang === 'en' ? body2En : body2Id,
    ].filter(Boolean),
    closingParagraph: lang === 'en' ? closingEn : closingId,
    signOff: lang === 'en' ? 'Sincerely,' : 'Hormat saya,',
    applicantName: ctx.fullName,
  };
}
