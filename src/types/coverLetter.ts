export type CoverLetterOutputLang = 'auto' | 'id' | 'en';
export type CoverLetterTone = 'professional' | 'executive' | 'technical';

export interface CoverLetterPortfolioContext {
  fullName: string;
  roleTitle: string;
  location: string;
  publicEmail: string;
  phoneDisplay: string;
  linkedinUrl: string;
  portfolioUrl: string;
  headline: string;
  summary: string;
  languagesText: string;
  kpis: Array<{ value: string; label: string }>;
  projects: Array<{
    title: string;
    category: string;
    period: string;
    organization: string;
    impactMetric: string;
    summary: string;
    description: string;
    tools: string[];
  }>;
  experiences: Array<{
    title: string;
    subtitle: string;
    period: string;
    location: string;
    details: string;
  }>;
  educations: Array<{
    title: string;
    subtitle: string;
    period: string;
    location: string;
    details: string;
  }>;
  certifications: Array<{
    title: string;
    subtitle: string;
    period: string;
    location: string;
    details: string;
  }>;
  trainings: Array<{
    title: string;
    subtitle: string;
    period: string;
    details: string;
  }>;
  achievements: Array<{
    title: string;
    subtitle: string;
    period: string;
    location: string;
    details: string;
  }>;
  skills: Array<{
    title: string;
    period: string;
    details: string;
  }>;
}

export interface CoverLetterMatchItem {
  requirement: string;
  portfolioEvidence: string;
}

export interface CoverLetterExperienceHighlight {
  title: string;
  description: string;
}

export interface TailoredCvExperience {
  title: string;
  subtitle: string;
  period: string;
  location: string;
  bullets: string[];
}

export interface TailoredCvProject {
  title: string;
  organization: string;
  category: string;
  period: string;
  impactMetric: string;
  summary: string;
  tools: string[];
}

export interface TailoredCvEducation {
  title: string;
  subtitle: string;
  period: string;
  location: string;
  details: string;
}

export interface TailoredCvCredential {
  title: string;
  subtitle: string;
  period: string;
  location: string;
  details: string;
}

export interface TailoredCvSkillGroup {
  category: string;
  items: string[];
}

export interface TailoredCvData {
  targetRoleHeadline: string;
  professionalSummary: string;
  atsKeywords: string[];
  experiences: TailoredCvExperience[];
  projects: TailoredCvProject[];
  educations: TailoredCvEducation[];
  certifications: TailoredCvCredential[];
  achievements: TailoredCvCredential[];
  trainings: TailoredCvCredential[];
  skillGroups: TailoredCvSkillGroup[];
  languagesText: string;
}

export interface CoverLetterDraft {
  detectedRole: string;
  detectedCompany: string;
  detectedLanguage: 'id' | 'en';
  matchScore: number;
  agentSummary: string;
  matchedHighlights: CoverLetterMatchItem[];
  selectedProjectTitles: string[];
  subjectLine: string;
  dateLine: string;
  recipientLines: string[];
  salutation: string;
  openingParagraph: string;
  highlightsIntroParagraph: string;
  experienceHighlights: CoverLetterExperienceHighlight[];
  bodyParagraphs: string[];
  closingParagraph: string;
  signOff: string;
  applicantName: string;
  tailoredCv?: TailoredCvData;
}

export interface CoverLetterGenerateRequest {
  jobRequirement: string;
  targetRole?: string;
  companyName?: string;
  hiringManager?: string;
  outputLanguage: CoverLetterOutputLang;
  tone: CoverLetterTone;
  customNotes?: string;
  refinementInstruction?: string;
  previousDraft?: CoverLetterDraft;
  portfolioContext: CoverLetterPortfolioContext;
}
