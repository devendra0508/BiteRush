import { supabase } from './supabase'

/**
 * Photo uploads.
 *
 * Everything goes into the public "images" bucket created by 02-security.sql.
 * Files are filed under the uploader's user id so two people can never
 * overwrite each other's pictures.
 */

const BUCKET = 'images'

/** Anything bigger than this is almost certainly an unedited camera photo. */
const MAX_BYTES = 5 * 1024 * 1024

/**
 * Upload one picture and return its public URL.
 * Throws an Error with a readable message if something goes wrong.
 */
export async function uploadImage(file, userId) {
  if (!file) throw new Error('No file chosen.')
  if (!file.type.startsWith('image/')) throw new Error('That file is not a picture.')
  if (file.size > MAX_BYTES) throw new Error('Picture is too big — please keep it under 5 MB.')

  const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase()
  const path = `${userId}/${crypto.randomUUID()}.${ext}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
  })
  if (error) throw new Error(error.message)

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

/**
 * Delete a picture we uploaded earlier, given the URL we stored.
 * Best effort — a failure here should never block saving a form.
 */
export async function deleteImage(url) {
  const path = pathFromPublicUrl(url)
  if (!path) return
  await supabase.storage.from(BUCKET).remove([path])
}

/** Pull "user-id/file.jpg" back out of a public URL. Null if it isn't ours. */
function pathFromPublicUrl(url) {
  if (typeof url !== 'string') return null
  const marker = `/storage/v1/object/public/${BUCKET}/`
  const at = url.indexOf(marker)
  return at === -1 ? null : decodeURIComponent(url.slice(at + marker.length))
}
