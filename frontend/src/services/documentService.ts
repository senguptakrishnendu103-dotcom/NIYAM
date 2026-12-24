import { requireSupabase } from '../lib/supabase'
import { api } from './api'
import type { UploadedDocument } from '../types/database.types'
import type { ExtractedPdfText } from '../types/document.types'

export const MAX_DOCUMENT_SIZE = Number(import.meta.env.VITE_MAX_UPLOAD_BYTES) || 20 * 1024 * 1024
const BUCKET = 'niyam-documents'

export const documentService = {
  async list(facilityId: string): Promise<UploadedDocument[]> {
    return api.listDocuments(facilityId)
  },

  async extractText(documentId: string): Promise<ExtractedPdfText> {
    return api.extractDocumentText(documentId)
  },

  async upload(file: File, facilityId: string, userId: string, category: string) {
    if (!file.name.toLowerCase().endsWith('.pdf') || file.type !== 'application/pdf') {
      throw new Error('Only PDF files with an application/pdf MIME type are accepted.')
    }
    if (file.size <= 0 || file.size > MAX_DOCUMENT_SIZE) {
      throw new Error(`PDF must be between 1 byte and ${Math.floor(MAX_DOCUMENT_SIZE / 1024 / 1024)} MB.`)
    }
    const client = requireSupabase()
    const fileId = crypto.randomUUID()
    const storagePath = `${facilityId}/${userId}/${fileId}.pdf`
    const { error: uploadError } = await client.storage.from(BUCKET).upload(storagePath, file, {
      contentType: 'application/pdf',
      upsert: false,
    })
    if (uploadError) throw uploadError

    try {
      return await api.createDocument({
        facility_id: facilityId,
        file_name: file.name,
        storage_path: storagePath,
        file_size: file.size,
        document_category: category,
      })
    } catch (metadataError) {
      const { error: cleanupError } = await client.storage.from(BUCKET).remove([storagePath])
      if (cleanupError) {
        const reason = metadataError instanceof Error ? metadataError.message : 'Unknown metadata error'
        throw new Error(`Document metadata save failed (${reason}) and uploaded file cleanup failed: ${cleanupError.message}`)
      }
      throw metadataError
    }
  },

  async signedPreview(path: string) {
    const { data, error } = await requireSupabase().storage.from(BUCKET).createSignedUrl(path, 60)
    if (error) throw error
    return data.signedUrl
  },

  async delete(document: UploadedDocument) {
    const client = requireSupabase()
    const { error: storageError } = await client.storage.from(BUCKET).remove([document.storage_path])
    if (storageError) throw storageError
    const { error } = await client.from('uploaded_documents').delete().eq('id', document.id)
    if (error) throw error
  },
}
