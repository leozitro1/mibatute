// src/supabase/authService.js
import {LEGAL_VERSION,registrationAcceptance} from '../legal/config.js';
import { supabase } from "./supabaseClient";
import { forgetReferral } from './referralLink.js';
import { captchaOptions } from '../security/turnstile.js';

/**
 * ✅ Garantiza que exista fila en public.usuarios con id = auth.uid().
 * IMPORTANTE: Esto requiere sesión (auth.uid()) para pasar RLS.
 */
export const ensureUsuarioRow = async (user, extraData = {}) => {
  const uid = user?.id;
  if (!uid) return { success: false, error: "No hay user.id" };

  const nombre =
    String(extraData?.nombre || user?.user_metadata?.nombre || "").trim() || null;

  const movil =
    String(extraData?.movil || user?.user_metadata?.movil || "").trim() || null;

  const ciudad =
    String(
      extraData?.ciudad ||
        extraData?.city ||
        user?.user_metadata?.ciudad ||
        ""
    ).trim() || null;

  const localidad =
    String(
      extraData?.localidad ||
        extraData?.localidad_es ||
        extraData?.location ||
        user?.user_metadata?.localidad ||
        user?.user_metadata?.locality ||
        ""
    ).trim() || null;

  // ✅ CLAVE: usar "id" como PK (como ya lo haces en profileService.js)
  const row = {
    id: uid,
    email: String(user?.email || "").trim().toLowerCase() || null,
    nombre,
    movil,
    ciudad,
    localidad,
  };

  // limpia undefined
  for (const k of Object.keys(row)) {
    if (row[k] === undefined) delete row[k];
  }

  const { error } = await supabase
    .from("usuarios")
    .upsert([row], { onConflict: "id" }); // ✅ conflicto por id

  if (error) return { success: false, error: error.message };
  return { success: true };
};

export const registerUser = async (email, password, extraData = {}, captchaToken) => {
  const acceptance=extraData.legal_acceptance;
  if(!registrationAcceptance(true,true,true)||acceptance?.terms_version!==LEGAL_VERSION||acceptance?.privacy_version!==LEGAL_VERSION||acceptance?.terms_accepted!==true||acceptance?.privacy_accepted!==true||acceptance?.adult_confirmed!==true||acceptance?.review_status!==registrationAcceptance(true,true,true)?.review_status)return {success:false,error:'Revisa y acepta las condiciones, la autorización de datos y la mayoría de edad.'};
  const cleanEmail = String(email || "").trim();
  const cleanPassword = String(password || "");

  const nombre = String(extraData?.nombre || "").trim();
  const movil = String(extraData?.movil || "").trim();
  if(!/^[0-9]{10}$/.test(movil))return {success:false,error:'El celular debe tener exactamente 10 dígitos, sin indicativo de país.'};

  const ciudad = String(extraData?.ciudad || extraData?.city || "").trim();
  const localidad = String(extraData?.localidad || extraData?.location || "").trim();

  // ✅ Redirección del correo de confirmación a tu app
  const emailRedirectTo = `${window.location.origin}/auth/callback`;

  const { data, error: authError } = await supabase.auth.signUp({
    email: cleanEmail,
    password: cleanPassword,
    options: {
      ...captchaOptions(captchaToken),
      emailRedirectTo,
      // ✅ guardamos en user_metadata (incluye compat con localidad_es)
      data: { nombre, movil, ciudad, localidad, localidad_es: localidad,legal_acceptance:acceptance,
        ...(extraData.referralToken ? { referral_token: extraData.referralToken } : {}),
      },
    },
  });

  if (authError) return { success: false, error: authError.message };

  const user = data?.user ?? null;
  const session = data?.session ?? null;

  if (!user) {
    return {
      success: false,
      error:
        "El usuario se creó pero no se recibió user (revisa configuración de Auth).",
    };
  }

  if (extraData.referralToken) forgetReferral();

  // ✅ Si NO hay sesión, significa que se requiere confirmación de email.
  // En ese caso NO podemos tocar tablas con RLS (no hay auth.uid()).
  if (!session) {
    return {
      success: true,
      user,
      needsEmailConfirmation: true,
    };
  }

  // ✅ Si sí hay sesión (caso raro cuando confirmaciones no aplican),
  // aseguramos fila en usuarios.
  const ensured = await ensureUsuarioRow(user, { nombre, movil, ciudad, localidad });
  if (!ensured.success) return ensured;

  return { success: true, user, session, needsEmailConfirmation: false };
};

export const loginUser = async (email, password, captchaToken) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email || "").trim(),
    password: String(password || ""),
    options: captchaOptions(captchaToken),
  });

  if (error) return { success: false, error: error.message, code: error.code, status: error.status };

  // ✅ Ya hay sesión, aquí sí se puede asegurar fila en usuarios
  const ensured = await ensureUsuarioRow(data.user, {});
  if (!ensured.success) {
    console.warn("ensureUsuarioRow login:", ensured.error);
  }

  return { success: true, user: data.user, session: data.session };
};

export const getSession = async () => {
  const { data, error } = await supabase.auth.getSession();
  if (error) return { success: false, error: error.message };

  const user = data.session?.user ?? null;

  if (user) {
    const ensured = await ensureUsuarioRow(user, {});
    if (!ensured.success) console.warn("ensureUsuarioRow session:", ensured.error);
  }

  return { success: true, session: data.session, user };
};

export const logoutUser = async () => {
  const { error } = await supabase.auth.signOut();
  if (error) return { success: false, error: error.message };
  return { success: true };
};
