import { requireSupabase } from '../lib/supabase'
import type { UploadedDocument } from '../types/database.types'

export const MAX_DOCUMENT_SIZE = Number(import.meta.env.VITE_MAX_UPLOAD_BYTES) || 20 * 1024 * 1024
const BUCKET = 'niyam-documents'

export const documentService = {
  async list(facilityId: string): Promise<UploadedDocument[]> {
    const { data, error } = await requireSupabase()
      .from('uploaded_documents')
      .select('*')
      .eq('facility_id', facilityId)
      .order('uploaded_at', { ascending: false })
    if (error) throw error
    return data as UploadedDocument[]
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

    const { data, error } = await client.from('uploaded_documents').insert({
      facility_id: facilityId,
      uploaded_by: userId,
      file_name: file.name,
      storage_path: storagePath,
      file_type: 'application/pdf',
      file_size: file.size,
      document_category: category,
      processing_status: 'uploaded',
      review_status: 'Not reviewed',
    }).select().single()
    if (error) {
      const { error: cleanupError } = await client.storage.from(BUCKET).remove([storagePath])
      if (cleanupError) {
        throw new Error(`Document metadata save failed and uploaded file cleanup failed: ${cleanupError.message}`)
      }
      throw error
    }
    return data as UploadedDocument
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
