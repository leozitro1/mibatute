import {isValidSalePrice, SALE_PRICE_ERROR} from '../config/salePrice.js';
import { assertArticleEditable } from './articleEditing.js';
// src/supabase/articleService.js
import { supabase } from "./supabaseClient";
import { savePhotoOrder } from './photoOrder.js';
import { commitPublication } from './publicationCredits.js';
import {checkSellerRegistration} from './sellerRegistration.js';
import { encodeCanvasImage, isPreparedCanvasImage } from '../imagekit/canvasImage.js';
import { uploadImageKitImage } from "../imagekit/imageService";
import { useLocalImages, removeLocalImages } from '../imagekit/localImages';
import { queryArticlesWithCondition } from "./articleQuery";

const MAX_IMAGES = 4;

// ===============================
// ✅ ESTÁNDAR DE IMÁGENES (GUARDIA EN SERVICE)
// ===============================
// Rechazar originales enormes (para evitar cuelgues al procesar canvas)
const MAX_ORIGINAL_MB = 8;

// Normalización (lo que realmente subimos)
const MAX_SIDE = 1600; // lado mayor
const OUT_FORMAT = "image/webp"; // "image/webp" o "image/jpeg"
const OUT_QUALITY = 0.82; // 0.75–0.85 recomendado

function bytesToMB(b) {
  return Math.round((b / (1024 * 1024)) * 100) / 100;
}

async function fileToImageBitmap(file) {
  // Respeta EXIF orientation en navegadores modernos
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      return await createImageBitmap(file);
    }
  }

  // Fallback
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function compressAndResizeImage(file) {
  if (!file) throw new Error("Archivo inválido.");
  if (!file.type?.startsWith("image/")) throw new Error("Solo se permiten imágenes.");

  // 1) Rechazar por peso original exagerado
  if (file.size > MAX_ORIGINAL_MB * 1024 * 1024) {
    throw new Error(
      `La imagen pesa ${bytesToMB(file.size)}MB. Máximo permitido: ${MAX_ORIGINAL_MB}MB.`
    );
  }

  // Files already cropped/encoded by our own canvas need no second lossy encoding.
  if (isPreparedCanvasImage(file, MAX_SIDE)) return file;

  // 2) Cargar bitmap/imagen
  const src = await fileToImageBitmap(file);
  const w = src.width;
  const h = src.height;

  // 3) Escala manteniendo proporción
  const maxDim = Math.max(w, h);
  const scale = maxDim > MAX_SIDE ? MAX_SIDE / maxDim : 1;

  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  let canvas;
  try {
    canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("No se pudo procesar la imagen (canvas).");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, outW, outH);
    const name = (file.name || "foto").replace(/\.[^.]+$/, "");
    return await encodeCanvasImage(canvas, { name, type: OUT_FORMAT, quality: OUT_QUALITY });
  } finally {
    src.close?.();
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

async function ensureOptimizedImage(file) {
  if (typeof document === "undefined") return file;

  return compressAndResizeImage(file);
}

function normalizeMode(v) {
  const s = String(v || "").toLowerCase().trim();
  if (s === "regalo") return "donacion"; // ✅ alias viejo -> unificado
  if (s === "donación") return "donacion";
  if (s.includes("don")) return "donacion";
  if (s.includes("venta")) return "venta";
  return s || "donacion";
}

/**
 * ✅ Insert/Update “a prueba de columnas”
 * Intenta escribir subcategory/subcategoria solo si existen.
 */



/**
 * ✅ RPC: Actualiza SOLO campos permitidos del artículo (sin moderación).
 * Esta RPC reemplaza el UPDATE directo para evitar que el dueño cambie is_hidden.
 */
async function rpcOwnerUpdateArticulo(articleId, updates = {}) {
  const {
    title = null,
    category = null,
    mode = null,
    price = null,
    city = null,
    locality = null,
    description = null,
    image_url = null,
  } = updates || {};

  const { error } = await supabase.rpc("owner_update_articulo", {
    p_articulo_id: articleId,
    p_title: title,
    p_category: category,
    p_mode: mode,
    p_price: price,
    p_city: city,
    p_locality: locality,
    p_description: description,
    p_image_url: image_url,
  });

  if (error) return { success: false, error: error.message };
  return { success: true };
}

async function removeStorageFiles(paths = []) {
  const clean = Array.from(paths || []).map(x => x?.file_id).filter(Boolean);
  if (!clean.length) return { success: true };
  try {
    if (useLocalImages) return await removeLocalImages(clean);
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/imagekit-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.session?.access_token || ""}` },
      body: JSON.stringify({ fileIds: clean }),
    });
    const body = await res.json();
    return res.ok ? { success: true } : { success: false, error: body.error };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function deleteArticleImages(articleId) {
  const { data, error } = await supabase.from("articulo_imagenes")
    .select("file_id").eq("articulo_id", articleId);
  if (error) return { success: false, error: error.message };
  return removeStorageFiles(data);
}

/**
 * Inserta imágenes en la tabla articulo_imagenes, con positions consecutivos.
 * images: [{url, path}]
 */
async function insertArticleImages({ articuloId, ownerId, images }) {
  const list = Array.from(images || []).filter((x) => x?.url && x?.path);
  if (!list.length) return { success: true, data: [] };

  const { data: last, error: lastErr } = await supabase
    .from("articulo_imagenes")
    .select("position")
    .eq("articulo_id", articuloId)
    .order("position", { ascending: false })
    .limit(1);

  if (lastErr) return { success: false, error: lastErr.message };

  const startPos = (last?.[0]?.position ?? -1) + 1;

  const rows = list.map((img, i) => ({
    articulo_id: articuloId,
    owner_id: ownerId,
    url: img.url,
    path: img.path,
    file_id: img.file_id || null,
    position: startPos + i,
  }));

  // ✅ OPT: columnas mínimas tras insert de imágenes
  let { data, error } = await supabase.from("articulo_imagenes").insert(rows).select("id,url,path,file_id,position");

  if (error?.message && /file_id/i.test(error.message)) {
    const rowsWithoutFileId = rows.map(row => { const copy = { ...row }; delete copy.file_id; return copy; });
    ({ data, error } = await supabase
      .from("articulo_imagenes")
      .insert(rowsWithoutFileId)
      .select("id,url,path,position"));
  }

  if (error) return { success: false, error: error.message };

  return { success: true, data };
}

/**
 * Trae un artículo y sus imágenes (ordenadas).
 */
export async function getArticleWithImages(articleId) {
  // ✅ OPT: columnas explícitas en vez de * (evita traer todo el row en cada edit)
  const { data, error } = await queryArticlesWithCondition(
      `article_view_totals(view_count),id,titulo,title,mode,tipo,estado,status,size_class,
       city,locality,location_reference,categoria,category,subcategoria,subcategory,
       description,price,catalog_attributes,inventory_cycle,inventory_limit,inventory_added,inventory_available,inventory_reserved,inventory_sold,inventory_withdrawn,
       owner_id,usuario_id,buyer_id,ganador_id,winner_id,recipient_id,
       image_url,imagen_url_principal,imagenes,is_featured,
       created_at,updated_at,delivered_at,
       articulo_imagenes:articulo_imagenes(id,url,path,file_id,position,created_at)`
    , columns => supabase.from("articulos").select(columns)
    .eq("id", articleId)
    .order("position", { foreignTable: "articulo_imagenes", ascending: true })
    .single());

  if (error) return { success: false, error: error.message };
  return { success: true, data };
}

/**
 * ✅ Sync opcional:
 * Mantiene articulos.imagenes = [urls...] según articulo_imagenes (ordenadas).
 * También intenta setear imagen_url_principal / image_url con la primera imagen.
 */
async function syncArticleImagesArray(articleId) {
  try {
    const { data: imgs, error } = await supabase
      .from("articulo_imagenes")
      .select("url, position")
      .eq("articulo_id", articleId)
      .order("position", { ascending: true });

    if (error) return { success: false, error: error.message };

    const urls = (Array.isArray(imgs) ? imgs : []).map((x) => x?.url).filter(Boolean);
    const first = urls[0] || null;

    // ✅ OPT: un solo UPDATE en vez de 3 separados
    const updatePayload = { imagenes: urls };
    updatePayload.image_url = first;
    updatePayload.imagen_url = first;
    updatePayload.imagen_url_principal = first;
    await supabase.from("articulos").update(updatePayload).eq("id", articleId);

    return { success: true, urls };
  } catch {
    return { success: true };
  }
}

/**
 * ✅ Publica un artículo nuevo y guarda de 1 a 4 imágenes.
 */
export async function publishArticle({ formData, files, user, useCredit = false, feature = false, requestId }) {
  if (!user?.id) return { success: false, error: "Usuario no autenticado" };

  const list = Array.from(files || []).filter(Boolean);
  if (list.length === 0) return { success: false, error: "Debes subir al menos 1 imagen" };
  if (list.length > MAX_IMAGES) return { success: false, error: `Máximo ${MAX_IMAGES} imágenes` };

  const rawMode = formData?.tipo ?? formData?.mode ?? "donacion";
  const mode = normalizeMode(rawMode);
  const price = mode === "venta" ? formData?.precio ?? formData?.price : 0;
  if (mode === "venta" && !isValidSalePrice(price)) {
    return { success: false, error: SALE_PRICE_ERROR };
  }

  const title = String(formData?.titulo ?? formData?.title ?? "").trim();
  const category = formData?.categoria ?? formData?.category ?? null;
  const subcategory = formData?.subcategoria ?? formData?.subcategory ?? null;

  // ✅ Estado del producto (1-10). Acepta varias llaves por compatibilidad.
  const estadoRaw =
    formData?.estado_producto ??
    formData?.estadoProducto ??
    formData?.conditionScore ??
    formData?.condition ??
    null;

  const estado_producto = (() => {
    if (estadoRaw === null || estadoRaw === undefined || String(estadoRaw).trim() === "") return null;
    const n = Number(estadoRaw);
    if (!Number.isFinite(n)) return null;
    const rounded = Math.round(n);
    return Math.max(1, Math.min(10, rounded));
  })();

  // The optional highlight is authorized separately from the article payload.
  const payload = {
    owner_id: user.id,
    owner_name: user.user_metadata?.nombre || user.email || "Usuario",
    title,
    category,
    subcategory,
    subcategoria: subcategory,
    mode,
    price,
    city: formData?.ciudad ?? formData?.city ?? null,
    locality: formData?.localidad_es ?? formData?.locality ?? null,
    location_reference: String(formData?.location_reference ?? formData?.locationReference ?? "").trim(),
    // ✅ Destacado (compatibilidad de columnas)
    is_featured: false,
    description: String(formData?.descripcion ?? formData?.description ?? "").trim(),
    estado_producto: formData.estado_producto === null ? null : estado_producto,
    catalog_attributes: formData.catalog_attributes || {},
    inventory_added: mode === "venta" ? formData.inventory_added ?? 1 : undefined,
    size_class: formData?.size_class || formData?.sizeClass || null,
    status: "disponible",
    applicants: [],
  };

  for (const k of Object.keys(payload)) {
    if (payload[k] === undefined) delete payload[k];
  }

  if (!payload.location_reference) return {success:false,error:"Escribe el barrio o una referencia general de ubicación."};
  if (payload.location_reference.length > 100) return {success:false,error:"La referencia de ubicación debe tener máximo 100 caracteres."};
  if (!requestId) return { success: false, error: "Falta el identificador de publicacion. Reabre el formulario." };
  const registration=await checkSellerRegistration(supabase,mode);
  if(registration)return registration;
  // Upload first: failed images never create a publication or consume a credit.
  // The final RPC stores primary images and the debit in one database transaction.
  const uploaded = [];
  const results = await Promise.allSettled(list.map(file => uploadArticleImage({ file, ownerId: user.id })));
  let uploadError = null;
  for (const result of results) {
    const image = result.status === 'fulfilled' ? result.value : null;
    if (image?.success) uploaded.push({ url: image.url, path: image.path, file_id: image.file_id || null });
    else uploadError = image?.error || result.reason?.message || 'Error subiendo una imagen';
  }
  if (uploadError) { await removeStorageFiles(uploaded); return { success: false, error: uploadError }; }
  const urls = uploaded.map(image => image.url);
  const result = await commitPublication(supabase, {
    article: { ...payload, imagenes: urls }, requestId, useCredit, feature,
  });
  if (!result.success) {
    // Only a definitive server refusal proves no row was committed. On a transport
    // error keep images intact: the idempotent retry may discover a committed row.
    if (result.code) await removeStorageFiles(uploaded);
    return result;
  }
  const articulo = result.article;
  // A retry after a lost response returns the existing row and never charges again.
  if (result.alreadyExists) {
    await removeStorageFiles(uploaded.filter(image => !(articulo.imagenes || []).includes(image.url)));
    return { success: true, data: articulo, balance: result.balance };
  }
  const images = await insertArticleImages({ articuloId: articulo.id, ownerId: user.id, images: uploaded });
  return { success: true, data: { ...articulo, articulo_imagenes: images.data || [], images: images.data || [] },
    balance: result.balance, cost: result.cost, warning: images.success ? undefined : images.error };
}

/**
 * Actualiza SOLO campos del artículo (no imágenes).
 * ✅ Ahora usa RPC segura.
 */
export async function updateArticleFields(articleId, updates = {}) {
  try {
    if (!articleId) return { success: false, error: "articleId es requerido" };
    await assertArticleEditable(supabase, articleId);

    const payload = {};
    for (const [k, v] of Object.entries(updates || {})) {
      if (v !== undefined) payload[k] = v;
    }

    // Intento mapear solo campos soportados por la RPC
    const mapped = {
      title: payload.title,
      category: payload.category,
      mode: payload.mode,
      price: payload.price,
      city: payload.city,
      locality: payload.locality,
      description: payload.description,
      image_url: payload.image_url,
    };

    // Limpieza: si no viene, mandamos null para que no reviente (la RPC setea exactamente)
    // Si quieres que "undefined" signifique "no cambiar", lo hacemos luego con una RPC distinta tipo patch.
    const r = await rpcOwnerUpdateArticulo(articleId, mapped);
    if (!r.success) return { success: false, error: r.error };

    const fresh = await getArticleWithImages(articleId);
    if (!fresh.success) return fresh;

    return { success: true, data: fresh.data };
  } catch (err) {
    return { success: false, error: err?.message || "Error inesperado" };
  }
}

/**
 * Sube UNA imagen a ImageKit en la carpeta del usuario.
 * Retorna { success, url, path }.
 *
 * ✅ NUEVO: optimiza antes de subir.
 */
export async function uploadArticleImage({ file, ownerId }) {
  if (!file) return { success: false, error: "Archivo (file) es requerido" };
  if (!ownerId) return { success: false, error: "ownerId es requerido" };

  let optimizedFile = file;

  try {
    optimizedFile = await ensureOptimizedImage(file);
  } catch (e) {
    return { success: false, error: e?.message || "No se pudo optimizar la imagen." };
  }

  const upload = await uploadImageKitImage({
    file: optimizedFile,
    folder: `/mibatute/articulos/${ownerId}`,
    fileName: `${Date.now()}-${Math.random().toString(16).slice(2)}-${optimizedFile.name || "articulo.webp"}`,
  });

  if (!upload.success) return upload;

  return {
    success: true,
    url: upload.thumbnailUrl || upload.url,
    path: upload.filePath || upload.url,
    file_id: upload.fileId || null,
  };
}

/**
 * Agrega nuevas imágenes a un artículo (sin pasar de 4).
 */
export async function addArticleImages(articleId, newFiles, ownerId = null) {
  try {
    if (!articleId) return { success: false, error: "articleId es requerido" };
    await assertArticleEditable(supabase, articleId);

    const files = Array.from(newFiles || []).filter(Boolean);
    if (!files.length) return { success: false, error: "No hay imágenes para agregar" };

    if (!ownerId) {
      const { data: art, error: artErr } = await supabase
        .from("articulos")
        .select("owner_id")
        .eq("id", articleId)
        .single();
      if (artErr) return { success: false, error: artErr.message };
      ownerId = art?.owner_id;
    }

    // ✅ OPT: head:true no trae datos, pero usamos id para mayor claridad
    const { count, error: cErr } = await supabase
      .from("articulo_imagenes")
      .select("id", { count: "exact", head: true })
      .eq("articulo_id", articleId);

    if (cErr) return { success: false, error: cErr.message };

    const current = Number(count || 0);
    const remaining = MAX_IMAGES - current;

    if (remaining <= 0) return { success: false, error: `Este artículo ya tiene ${MAX_IMAGES} imágenes` };
    if (files.length > remaining) {
      return { success: false, error: `Solo puedes agregar ${remaining} imagen(es) más` };
    }

    const results = await Promise.all(files.map((file) => uploadArticleImage({ file, ownerId })));

    const ok = results.filter((r) => r?.success);
    const fail = results.find((r) => !r?.success);

    if (fail) {
      await removeStorageFiles(ok);
      return { success: false, error: fail.error || "Error subiendo una imagen" };
    }

    const uploaded = ok.map((r) => ({ url: r.url, path: r.path, file_id: r.file_id || null }));

    const ins = await insertArticleImages({ articuloId: articleId, ownerId, images: uploaded });
    if (!ins.success) {
      await removeStorageFiles(uploaded);
      return ins;
    }

    await syncArticleImagesArray(articleId);
    return { success: true, data: ins.data };
  } catch (err) {
    return { success: false, error: err?.message || "Error inesperado" };
  }
}

/**
 * ✅ Reemplaza UNA imagen (mantiene posición).
 */
export async function replaceArticleImage(imageId, newFile, ownerId) {
  try {
    if (!imageId) return { success: false, error: "imageId es requerido" };
    if (!newFile) return { success: false, error: "newFile es requerido" };
    if (!ownerId) return { success: false, error: "ownerId es requerido" };

    const { data: oldImg, error: rErr } = await supabase
      .from("articulo_imagenes")
      .select("id, articulo_id, url,path,file_id,position")
      .eq("id", imageId)
      .single();

    if (rErr) return { success: false, error: rErr.message };

    await assertArticleEditable(supabase, oldImg.articulo_id);

    const up = await uploadArticleImage({ file: newFile, ownerId });
    if (!up.success) return up;

    // ✅ OPT: columnas mínimas tras update de imagen
    const { data, error: uErr } = await supabase
      .from("articulo_imagenes")
      .update({ url: up.url, path: up.path, file_id: up.file_id || null })
      .eq("id", imageId)
      .select("id,url,path,file_id,position")
      .single();

    if (uErr) {
      await removeStorageFiles([up]);
      return { success: false, error: uErr.message };
    }

    const cleanup = await removeStorageFiles([oldImg]);
    if (!cleanup.success) {
      const { error: rollbackError } = await supabase.from("articulo_imagenes")
        .update({ url: oldImg.url, path: oldImg.path, file_id: oldImg.file_id }).eq("id", imageId);
      if (!rollbackError) await removeStorageFiles([up]);
      if (oldImg.articulo_id) await syncArticleImagesArray(oldImg.articulo_id);
      return { success: false, error: cleanup.error };
    }
    if (oldImg?.articulo_id) await syncArticleImagesArray(oldImg.articulo_id);

    return { success: true, data };
  } catch (err) {
    return { success: false, error: err?.message || "Error inesperado" };
  }
}

/**
 * Elimina una imagen por id (borra DB + Storage).
 */
export async function deleteArticleImage(imageId) {
  try {
    if (!imageId) return { success: false, error: "imageId es requerido" };

    const { data: img, error } = await supabase.rpc('owner_remove_article_photo', { p_image_id: imageId });
    if (error || !img?.articulo_id) return { success: false, error: error?.message || 'No se pudo retirar la foto.' };
    const del = await removeStorageFiles([img]);
    if (!del.success) return { success: true, warning: 'La foto se retiró de la publicación, pero no se pudo completar la limpieza del archivo.' };

    return { success: true };
  } catch (err) {
    return { success: false, error: err?.message || "Error inesperado" };
  }
}

/**
 * Reordena imágenes: recibe array de IDs en el orden final.
 */
export async function reorderArticleImages(articleId,orderIds=[]) {
  return savePhotoOrder(supabase,articleId,orderIds);
}

/**
 * ✅ updateArticle (para tu EditArticleModal)
 * ✅ Ahora usa RPC segura para actualizar campos.
 */
export async function updateArticle(articleId, formData = {}, file = null, {imageOrder=null} = {}) {
  try {
    if (!articleId) return { success: false, error: "articleId es requerido" };
    await assertArticleEditable(supabase, articleId);
    const { data: auth } = await supabase.auth.getSession();
    const uid = auth?.session?.user?.id;
    if (!uid) return { success: false, error: "Debes iniciar sesion." };
    const mode = normalizeMode(formData.tipo ?? formData.mode);
    const price = mode === "venta" ? formData.price : 0;
    if (mode === "venta" && !isValidSalePrice(price)) {
      return { success: false, error: SALE_PRICE_ERROR };
    }
    const title = (formData.titulo ?? formData.title ?? "").trim();
    const description = (formData.descripcion ?? formData.description ?? "").trim();
    const locationReference = String(formData.location_reference ?? formData.locationReference ?? "").trim();
    if (!locationReference) return {success:false,error:"Escribe el barrio o una referencia general de ubicación."};
    if (locationReference.length > 100) return {success:false,error:"La referencia de ubicación debe tener máximo 100 caracteres."};
    const category = formData.categoria ?? formData.category;
    const subcategory = formData.subcategoria ?? formData.subcategory;
    const condition = formData.estado_producto == null ? null : Number(formData.estado_producto);
    if (condition !== null && (!Number.isInteger(condition) || condition < 1 || condition > 10)) {
      return { success: false, error: "Selecciona un estado valido." };
    }
    if (!title || !category || !subcategory) {
      return { success: false, error: "Completa titulo, categoria y subcategoria." };
    }
    if(imageOrder){
      const saved=await savePhotoOrder(supabase,articleId,imageOrder,{title,description,category,subcategory,mode,price,catalog_attributes:formData.catalogAttributes || {},
        city:formData.ciudad??formData.city,locality:formData.localidad_es??formData.locality,
        location_reference:locationReference,
        size_class:formData.sizeClass || null,
        ...(Object.hasOwn(formData,'estado_producto')?{estado_producto:condition}:{})});
      if(!saved.success||!file)return saved;
      const added=await addArticleImages(articleId,[file],uid);
      return added.success?getArticleWithImages(articleId):added;
    }
    const { data, error } = await supabase.from("articulos").update({
      title, titulo: title, description, category, categoria: category,
      subcategory, subcategoria: subcategory, mode, tipo: mode, price, catalog_attributes:formData.catalogAttributes || {},
      city: formData.ciudad ?? formData.city,
      locality: formData.localidad_es ?? formData.locality,
      location_reference: locationReference,
      is_featured: !!formData.is_featured,
      size_class: formData.sizeClass || null,
      ...(Object.hasOwn(formData,'estado_producto') ? { estado_producto: condition } : {}),
    }).eq("id", articleId).eq("owner_id", uid)
      .in("status", ["disponible", "pausado"]).select("id").single();
    if (error || !data) return { success: false, error: /estado_producto/.test(error?.message || "")
      ? "Falta habilitar estado_producto en Supabase. Ejecuta la migracion del estado del articulo."
      : error?.message || "No se pudo actualizar el articulo." };
    if (file) {
      const added = await addArticleImages(articleId, [file], uid);
      if (!added.success) return added;
    }
    return getArticleWithImages(articleId);
  } catch (err) {
    return { success: false, error: err?.message || "Error inesperado" };
  }
}
