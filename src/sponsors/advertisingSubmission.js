import { isAdvertisingRequestId } from './advertisingRequests.js';

export async function sendReviewedAdvertising({ review, attempt, upload, submit, currentUserId }) {
  if (!review || !attempt || !isAdvertisingRequestId(attempt.id) || !review.file || review.file !== attempt.file || review.userId !== attempt.userId || currentUserId() !== review.userId) {
    throw new Error('Revisa el anuncio con tu cuenta antes de confirmar el envío.');
  }
  if (attempt.inFlight) throw new Error('El envío ya está en curso.');
  attempt.inFlight = true;
  try {
    if (!attempt.image) {
      const uploaded = await upload({ file: review.file, ownerId: review.userId });
      if (!uploaded.success || typeof uploaded.url !== 'string' || !uploaded.url) throw new Error(uploaded.error || 'No se pudo subir la imagen.');
      attempt.image = uploaded.url;
    }
    if (currentUserId() !== review.userId) throw new Error('La sesión cambió antes del envío. Inicia sesión y vuelve a revisar.');
    const id = await submit({ p_id: attempt.id, p_data: review.data, p_image_url: attempt.image });
    if (id !== attempt.id) throw new Error('No se pudo confirmar el envío. Intenta nuevamente con esta misma solicitud.');
    attempt.submitted = true;
    return id;
  } finally { attempt.inFlight = false; }
}
