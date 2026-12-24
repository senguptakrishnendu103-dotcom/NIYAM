export interface ExtractedPdfText {
  status: 'TEXT_EXTRACTED' | 'NO_TEXT_FOUND'
  page_count: number
  pages_checked: number
  pages_with_text: number
  text: string
  text_truncated: boolean
}
