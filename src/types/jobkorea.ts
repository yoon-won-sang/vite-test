export interface JobKoreaItem {
  id: string
  legacyJobNo?: string
  title: string
  companyName: string
  postingCompanyName?: string
  createdAt: string
  applicationPeriod?: {
    start: string
    end: string
  }
  careerType?: string
  careerRange?: number
  educationCode?: string
  skills?: string[]
  tools?: string[]
  locations?: string[]
  jobClassification?: string
  link?: string
  readCount?: number
}
