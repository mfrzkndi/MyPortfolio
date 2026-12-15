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
