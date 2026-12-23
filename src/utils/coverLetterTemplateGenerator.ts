import type {
  CoverLetterDraft,
  CoverLetterMatchItem,
  CoverLetterOutputLang,
  CoverLetterPortfolioContext,
  CoverLetterTone,
  TailoredCvData,
} from '../types/coverLetter';

function stripInlineMarkdownLinks(raw: string): string {
  return raw.replace(/\[([^\]\n]{1,120})\]\(([^)\s]{1,500})\)/g, '$1');
}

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
    input.hiringManager?.trim() || (lang === 'en' ? 'Hiring Committee' : 'Tim Rekrutmen');

  const projectNames = selectedProjects.map((p) => p.title);
  const firstProj = selectedProjects[0];
  const secondProj = selectedProjects[1];
  const toolsText = highlightedTools.join(', ') || 'SQL, Power BI, Python';

  const eduPhraseEn = primaryEdu
    ? `${primaryEdu.title}${primaryEdu.subtitle ? ` (${primaryEdu.subtitle})` : ''}`
    : "Bachelor's Degree in Industrial Engineering";
  const eduPhraseId = primaryEdu
    ? `${primaryEdu.title}${primaryEdu.subtitle ? ` (${primaryEdu.subtitle})` : ''}`
    : 'Sarjana Teknik Industri';

  const toneOpeningId =
    input.tone === 'executive'
      ? `Saya menyampaikan ketertarikan yang kuat untuk melamar posisi **${detectedRole}** di ${detectedCompany}. Dengan latar belakang pendidikan ${eduPhraseId} serta pengalaman dalam riset operasi dan analitik strategis, saya membawa fondasi kuantitatif yang kuat, keahlian pemodelan data, serta rekam jejak menerjemahkan data operasional kompleks menjadi rekomendasi bisnis bernilai tambah.`
      : input.tone === 'technical'
        ? `Melalui surat ini, saya mengajukan lamaran untuk posisi **${detectedRole}** di ${detectedCompany}. Berbekal latar belakang ${eduPhraseId} dan pengalaman langsung dalam riset operasi serta rekayasa sistem data menggunakan ${toolsText}, saya siap merancang alur analitik, model optimasi, dan pelaporan terotomasi yang akurat.`
        : `Saya menulis surat ini untuk menyampaikan minat yang kuat terhadap posisi **${detectedRole}** di ${detectedCompany}. Dengan latar belakang ${eduPhraseId} dan pengalaman praktis sebagai praktisi riset operasi serta analitik data, saya membawa fondasi analitis yang kuat dan kemampuan mengubah data operasional maupun finansial menjadi rekomendasi strategis yang dapat ditindaklanjuti.`;

  const toneOpeningEn =
    input.tone === 'executive'
      ? `I am writing to express my strong interest in the **${detectedRole}** position at ${detectedCompany}. With a ${eduPhraseEn} and proven experience delivering data-driven operations research initiatives, I bring a rigorous analytical foundation, strategic modeling expertise, and a track record of translating complex operational datasets into measurable executive recommendations.`
      : input.tone === 'technical'
        ? `I am writing to express my strong interest in the **${detectedRole}** position at ${detectedCompany}. Holding a ${eduPhraseEn} and hands-on experience in operations research and analytics pipelines using ${toolsText}, I bring deep proficiency in statistical modeling, automated reporting systems, and structured engineering problem-solving.`
        : `I am writing to express my strong interest in the **${detectedRole}** position at ${detectedCompany}. With a ${eduPhraseEn} and professional experience in operations research and data analytics, I bring a rigorous analytical foundation, advanced data modeling expertise, and a proven track record of translating complex operational data into actionable recommendations.`;

  const highlightsIntroId =
    `Meskipun fokus pekerjaan saya berpusat pada riset operasi dan analitik industri, kompetensi inti yang dibutuhkan untuk posisi ${detectedRole}—seperti evaluasi kuantitatif, otomasi pelaporan, tata kelola kepatuhan, dan kolaborasi lintas fungsi—merupakan bagian inti dari praktik kerja saya sehari-hari. Poin utama dari pengalaman saya meliputi:`;

  const highlightsIntroEn =
    `While my recent work has centered on operations research and analytics, the core competencies required for ${detectedRole}—quantitative evaluation, data automation, compliance auditing, and cross-functional stakeholder alignment—are central to my daily practice. Key highlights from my experience include:`;

  const experienceHighlights =
    lang === 'en'
      ? [
          {
            title: 'Quantitative Impact & Operational Analysis',
            description: primaryExp
              ? `As ${primaryExp.title} at ${primaryExp.subtitle} (${primaryExp.period}), regularly evaluated performance variances against established plans, quantifying operational gains and efficiency losses to guide management decisions.`
              : `Regularly evaluated performance metrics and variances between actual outcomes and targets to guide structured management decisions.`,
          },
          {
            title: 'Data Automation & Reporting Pipelines',
            description: firstProj
              ? `Skilled in ${toolsText} to build automated reporting workflows and dashboards. Spearheaded ${firstProj.title}${firstProj.impactMetric ? ` (${firstProj.impactMetric})` : ''}, where ${firstProj.summary}`
              : `Proficient in ${toolsText} to design automated reporting pipelines and executive dashboards that reduce manual workload and data discrepancies.`,
          },
          {
            title: 'Program Evaluation & Compliance Governance',
            description: primaryCert
              ? `Experienced in monitoring system compliance and aligning operational programs with industry standards, strengthened by ${primaryCert.title} (${primaryCert.subtitle})${secondProj ? ` and delivery of ${secondProj.title}` : ''}.`
              : secondProj
                ? `Applied structured evaluation frameworks through ${secondProj.title}, aligning cross-functional metrics with operational compliance standards.`
                : `Experienced in auditing operational workflows, ensuring compliance alignment, and designing structured performance evaluation frameworks.`,
          },
          {
            title: 'Cross-Functional Collaboration & Industry Acumen',
            description:
              input.customNotes?.trim() ||
              `Worked closely with Operations, Engineering, Plant, and QHSE stakeholders to translate complex technical requirements into practical, safety-conscious execution plans.`,
          },
        ]
      : [
          {
            title: 'Analisis Kuantitatif & Evaluasi Dampak',
            description: primaryExp
              ? `Sebagai ${primaryExp.title} di ${primaryExp.subtitle} (${primaryExp.period}), secara konsisten mengevaluasi deviasi performa terhadap target serta mengukur dampak efisiensi untuk mendukung keputusan manajemen.`
              : `Terbiasa mengevaluasi kinerja operasional dan finansial secara kuantitatif untuk menghasilkan rekomendasi keputusan berbasis bukti.`,
          },
          {
            title: 'Otomasi Data & Sistem Pelaporan',
            description: firstProj
              ? `Menguasai ${toolsText} untuk membangun alur pelaporan otomatis dan dashboard eksekutif. Menginisiasi proyek ${firstProj.title}${firstProj.impactMetric ? ` (${firstProj.impactMetric})` : ''}, di mana ${firstProj.summary}`
              : `Terampil memanfaatkan ${toolsText} untuk membangun pipeline pengolahan data terotomasi yang meminimalkan kesalahan input manual.`,
          },
          {
            title: 'Evaluasi Program & Kepatuhan Operasional',
            description: primaryCert
              ? `Berpengalaman mengawal kepatuhan sistem terhadap standar organisasi dan keselamatan kerja, diperkuat dengan sertifikasi ${primaryCert.title} (${primaryCert.subtitle})${secondProj ? ` serta implementasi ${secondProj.title}` : ''}.`
              : secondProj
                ? `Menerapkan kerangka evaluasi terstruktur melalui proyek ${secondProj.title} guna menyelaraskan standar operasional lintas tim.`
                : `Berpengalaman memantau kepatuhan sistem serta merancang kerangka penilaian kinerja berbasis data yang objektif.`,
          },
          {
            title: 'Kolaborasi Lintas Fungsi & Ketajaman Industri',
            description:
              input.customNotes?.trim() ||
              `Terbiasa bersinergi bersama tim Operations, Engineering, Plant, dan QHSE untuk menerjemahkan kebutuhan teknis di lapangan menjadi eksekusi operasional yang terukur.`,
          },
        ];

  const alignmentBodyId =
    `Saya yakin bahwa latar belakang Teknik Industri, kemampuan analisis statistik, serta pendekatan kerja berbasis data memungkinkan saya untuk berkontribusi secara efektif di ${detectedCompany} dalam mengevaluasi inisiatif strategis, menjaga ketepatan pelaporan, dan menghadirkan rekomendasi analitis yang selaras dengan sasaran perusahaan.`;

  const alignmentBodyEn =
    `I am confident that my strong background in Industrial Engineering, statistical analysis, and data-driven planning will allow me to effectively support ${detectedCompany} in evaluating key initiatives, optimizing workflows, and delivering comprehensive analytical recommendations aligned with corporate objectives.`;

  const closingId =
    `Terima kasih atas waktu dan pertimbangan Bapak/Ibu. Saya menyambut baik kesempatan untuk berdiskusi lebih lanjut mengenai bagaimana kemampuan analitis dan pengalaman saya dapat memberikan kontribusi nyata bagi tim di ${detectedCompany}.`;

  const closingEn =
    `Thank you for your time and consideration. I welcome the opportunity to discuss how my analytical skills and industry experience can contribute to your team at ${detectedCompany}.`;

  // Build synchronized Tailored ATS CV data ordered by job requirement relevance
  const orderedProjects = scoredProjects.slice(0, 5).map((s) => ({
    title: s.project.title,
    organization: s.project.organization,
    category: s.project.category,
    period: s.project.period,
    impactMetric: s.project.impactMetric,
    summary: stripInlineMarkdownLinks(s.project.summary),
    tools: s.project.tools.slice(0, 8),
  }));

  const orderedExperiences = ctx.experiences
    .map((exp, idx) => {
      const bullets = stripInlineMarkdownLinks(exp.details)
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
      const rankedBullets = bullets
        .map((b, bIdx) => ({
          text: b,
          score: scoreTextOverlap(b, reqKeywords).length * 10 - bIdx,
        }))
        .sort((a, b) => b.score - a.score)
        .map((b) => b.text)
        .slice(0, 5);
      const expScore = scoreTextOverlap(`${exp.title} ${exp.subtitle} ${exp.details}`, reqKeywords).length * 10 - idx;
      return {
        data: {
          title: exp.title,
          subtitle: exp.subtitle,
          period: exp.period,
          location: exp.location,
          bullets: rankedBullets,
        },
        score: expScore,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((e) => e.data);

  const keywordMatchedSkills = Array.from(
    new Set(
      [...matchedTools, ...coveredKeywords.filter((kw) => kw.length >= 3)].slice(0, 12),
    ),
  );

  const atsKeywords = keywordMatchedSkills.length > 0
    ? keywordMatchedSkills
    : highlightedTools.slice(0, 8);

  const skillGroups = [
    ...(matchedTools.length > 0
      ? [
          {
            category: lang === 'en' ? 'Role-Matched Competencies' : 'Kompetensi Utama Sesuai Lowongan',
            items: matchedTools.slice(0, 10),
          },
        ]
      : []),
    ...ctx.skills
      .map((s) => ({
        category: s.title,
        items: s.details
          .split(/\n|,|·/)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 12),
      }))
      .filter((sg) => sg.category && sg.items.length > 0),
  ].slice(0, 5);

  const tailoredSummary =
    lang === 'en'
      ? `Industrial Engineering graduate (${primaryEdu?.subtitle || 'GPA 3.81/4.00'}) with hands-on operations research and data analytics expertise aligned with ${detectedRole} requirements at ${detectedCompany}. Proficient in ${toolsText}, with verified impact across ${projectNames.slice(0, 2).join(' and ') || 'operational analytics initiatives'}. Committed to translating complex operational and financial data into structured, decision-ready recommendations.`
      : `Lulusan Teknik Industri (${primaryEdu?.subtitle || 'IPK 3.81/4.00'}) dengan keahlian riset operasi dan analitik data yang selaras dengan kebutuhan posisi ${detectedRole} di ${detectedCompany}. Terampil menggunakan ${toolsText} dengan rekam jejak nyata pada ${projectNames.slice(0, 2).join(' dan ') || 'inisiatif analitik operasional'}. Berkomitmen menerjemahkan data operasional kompleks menjadi rekomendasi strategis yang terukur.`;

  const tailoredCv: TailoredCvData = {
    targetRoleHeadline: ctx.roleTitle
      ? `${ctx.roleTitle} | ${detectedRole}`
      : detectedRole,
    professionalSummary: tailoredSummary,
    atsKeywords,
    experiences: orderedExperiences,
    projects: orderedProjects,
    educations: ctx.educations.slice(0, 5).map((e) => ({
      title: e.title,
      subtitle: e.subtitle,
      period: e.period,
      location: e.location,
      details: e.details.replace(/\n/g, ' | '),
    })),
    certifications: ctx.certifications.slice(0, 8).map((c) => ({
      title: c.title,
      subtitle: c.subtitle,
      period: c.period,
      location: c.location,
      details: stripInlineMarkdownLinks(c.details),
    })),
    achievements: ctx.achievements.slice(0, 6).map((a) => ({
      title: a.title,
      subtitle: a.subtitle,
      period: a.period,
      location: a.location,
      details: stripInlineMarkdownLinks(a.details),
    })),
    trainings: ctx.trainings.slice(0, 8).map((t) => ({
      title: t.title,
      subtitle: t.subtitle,
      period: t.period,
      location: '',
      details: stripInlineMarkdownLinks(t.details),
    })),
    skillGroups,
    languagesText: ctx.languagesText,
  };

  return {
    detectedRole,
    detectedCompany,
    detectedLanguage: lang,
    matchScore,
    agentSummary:
      lang === 'en'
        ? `Generated offline via Portfolio Template Mode using ${coveredKeywords.length} matched requirement terms and ${projectNames.length} relevant portfolio projects. Cover letter and ATS CV are synchronized.`
        : `Disusun otomatis melalui Mode Template Portofolio berdasarkan ${coveredKeywords.length} kata kunci lowongan yang cocok dan ${projectNames.length} proyek portofolio relevan. Cover letter dan CV ATS telah disinkronkan.`,
    matchedHighlights: matchedHighlights.slice(0, 4),
    selectedProjectTitles: projectNames,
    subjectLine:
      lang === 'en'
        ? `Application for ${detectedRole}`
        : `Lamaran untuk Posisi ${detectedRole}`,
    dateLine: formatDate(lang),
    recipientLines: [recipientLead, detectedCompany].filter(Boolean),
    salutation:
      lang === 'en'
        ? `Dear ${recipientLead},`
        : `Yth. ${recipientLead},`,
    openingParagraph: lang === 'en' ? toneOpeningEn : toneOpeningId,
    highlightsIntroParagraph: lang === 'en' ? highlightsIntroEn : highlightsIntroId,
    experienceHighlights,
    bodyParagraphs: [lang === 'en' ? alignmentBodyEn : alignmentBodyId],
    closingParagraph: lang === 'en' ? closingEn : closingId,
    signOff: lang === 'en' ? 'Sincerely,' : 'Hormat saya,',
    applicantName: ctx.fullName,
    tailoredCv,
  };
}
