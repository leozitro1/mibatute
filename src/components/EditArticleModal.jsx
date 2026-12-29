import {useStickerSettings} from './stickerSettingsContext.js';
import {visibleSticker} from './publicationStickers.js';
import {setArticleCoverSticker} from '../supabase/coverSticker.js';
import CoverFrameEditor from './CoverFrameEditor.jsx';
import {DEFAULT_COVER_FRAME,normalizeCoverFrame} from './coverFrame.js';
import {setArticleCoverFrame} from '../supabase/coverFrame.js';
import {supabase} from '../supabase/supabaseClient.js';
import { combinedIssue } from './contentPolicy.js';
import { taxonomyError } from '../data/productTaxonomy.js';
// src/components/EditArticleModal.jsx
import SaleInventory from "./SaleInventory.jsx";
import { useEffect, useMemo, useState } from "react";
import {
  updateArticle,
  getArticleWithImages,
  addArticleImages,
  deleteArticleImage,
  replaceArticleImage,
} from "../supabase/articleService";
import { X, Camera, Loader2, Trash2, Plus, RefreshCw } from "lucide-react";
import ArticleFields from "./ArticleFields";
import ArticleFaqEditor from "./ArticleFaqEditor.jsx";
import { articleFaqIssue, cleanArticleFaq } from "./articleFaq.js";
import {validatePublicationText,locationReferenceIssue,attributeIssue} from './articleValidation.js';
import {cachedPublicationRules} from '../supabase/publicationRules.js';
import PhotoOrderControls from "./PhotoOrderControls.jsx";
import { movePhoto,orderPhotos } from "./photoOrder.js";
import { getEditableArticle } from "./editArticleData";

const FALLBACK_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" width="800" height="400">
    <rect width="100%" height="100%" fill="#f3f4f6"/>
    <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
      fill="#6b7280" font-family="Arial" font-size="22" font-weight="700">
      Sin imagen
    </text>
  </svg>
`);

export default function EditArticleModal({ isOpen, onClose, article, onUpdateSuccess, onAcquireCredits, inventoryOnly = false, categories = [] }) {
  const [loading, setLoading] = useState(false);

  // ✅ Form (alineado a migración ES)
  const [formData, setFormData] = useState(() => getEditableArticle());

  // imágenes (gestión)
  const [fullArticle, setFullArticle] = useState(null);
  const [imgBusyId, setImgBusyId] = useState(null);
  const [addingBusy, setAddingBusy] = useState(false);
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [imageOrder,setImageOrder] = useState([]);
  const [frame,setFrame]=useState(DEFAULT_COVER_FRAME);
  const [savedFrame,setSavedFrame]=useState(DEFAULT_COVER_FRAME);
  const [editingFrame,setEditingFrame]=useState(false);
  const [sticker,setSticker]=useState(null);
  const [savedSticker,setSavedSticker]=useState(null);
  const stickerSettings=useStickerSettings();

  const originalImages=useMemo(()=>[...((fullArticle||article)?.articulo_imagenes||[])].sort((a,b)=>(a.position??0)-(b.position??0)),[fullArticle,article]);
  const images=useMemo(()=>orderPhotos(originalImages,imageOrder),[originalImages,imageOrder]);
  const orderChanged=images.some((image,index)=>image.id!==originalImages[index]?.id);
  const preview=images[0]?.url||(fullArticle||article)?.imagen_url_principal||(fullArticle||article)?.image_url||'';
  const imageBusy=loading||addingBusy||!!imgBusyId||refreshBusy;
  const reorderPhotos=(from,to)=>{
    if(from===0||to===0){setFrame(DEFAULT_COVER_FRAME);setEditingFrame(false);}
    setImageOrder(movePhoto(images,from,to).map(image=>image.id));
  };

  const remainingSlots = useMemo(() => Math.max(0, 4 - images.length), [images.length]);

  const refreshArticle = async (id) => {
    if (!id) return;
    setRefreshBusy(true);
    const res = await getArticleWithImages(id);
    if (res?.success) setFullArticle(res.data);
    setRefreshBusy(false);
  };

  useEffect(() => {
    if (!article || !isOpen) return;
    let alive = true;
    Promise.resolve().then(()=>{if(alive){setFormData(getEditableArticle(article));setFullArticle(null);setImageOrder([]);setRefreshBusy(true);setEditingFrame(false);}});
    supabase.from('articulos').select('cover_frame,cover_sticker').eq('id',article.id).maybeSingle().then(({data})=>{
      if(!alive)return;
      const next=normalizeCoverFrame(data?.cover_frame);
      setFrame(next);setSavedFrame(next);setSticker(data?.cover_sticker||null);setSavedSticker(data?.cover_sticker||null);
    });
    getArticleWithImages(article.id).then(res => {
      if (!alive) return;
      if (res.success) {
        setFullArticle(res.data);
        setFormData(getEditableArticle(res.data));
      } else {
        alert("No se pudo cargar la publicación: " + res.error);
      }
      setRefreshBusy(false);
    });
    return () => { alive = false; };
  }, [article, isOpen]);

  if (!isOpen) return null;

  const ownerId = fullArticle?.owner_id || article?.owner_id || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!article?.id) return;

    setLoading(true);

    const previous = getEditableArticle(fullArticle || article);
    const contactError = validatePublicationText(formData.title,formData.description,cachedPublicationRules(),previous) || combinedIssue(formData,previous) || locationReferenceIssue(formData.locationReference,cachedPublicationRules());
    if (contactError) {
      setLoading(false);
      return alert(contactError);
    }
    if (!formData.city || !formData.locality) {
      setLoading(false);
      return alert("Selecciona ciudad y localidad.");
    }
    const taxonomyIssue = categories.some(row => row.key === formData.category)
      ? taxonomyError(categories,formData,value=>attributeIssue(value,cachedPublicationRules())) : '';
    if (taxonomyIssue) { setLoading(false); return alert(taxonomyIssue); }
    const hasFaq = Object.hasOwn(fullArticle ?? {}, 'faq');
    const faqChanged = hasFaq && JSON.stringify(formData.faq) !== JSON.stringify(fullArticle.faq);
    const faqError = faqChanged && articleFaqIssue(formData.faq,cachedPublicationRules(),previous.faq);
    if (faqError) { setLoading(false); return alert(faqError); }
    const { faq, ...fields } = formData;
    const originalMode = getEditableArticle(fullArticle || article).mode;
    const payload = {
      ...fields,
      ...(faqChanged ? { faq: cleanArticleFaq(faq) } : {}),
      mode: originalMode,
      tipo: originalMode,
      estado_producto: formData.conditionScore,
    };

    const result = await updateArticle(article.id, payload, null, {imageOrder:orderChanged?images.map(image=>image.id):null,
      lockIdentity:(fullArticle || article)?.inventory_limit != null});

    if (result?.success) {
      if(orderChanged||JSON.stringify(frame)!==JSON.stringify(savedFrame)){
        const saved=await setArticleCoverFrame(article.id,frame);
        if(!saved.success){setLoading(false);return alert('Se guardó la publicación, pero no el encuadre: '+saved.error);}
      }
      const nextSticker=visibleSticker(sticker,stickerSettings,{mode:originalMode,condition:formData.conditionScore,featured:!!(fullArticle||article)?.is_featured})?sticker:null;
      if(orderChanged||JSON.stringify(sticker)!==JSON.stringify(savedSticker)){
        const saved=await setArticleCoverSticker(article.id,nextSticker);
        if(!saved.success){setLoading(false);return alert('Se guardó la publicación, pero no el sticker: '+saved.error);}
      }
      alert("¡Cambios guardados!");
      await onUpdateSuccess?.({...result.data,cover_sticker:nextSticker});
      onClose?.();
    } else {
      alert("Error al actualizar: " + (result?.error || "Error"));
    }

    setLoading(false);
  };

  const handleAddImages = async (files) => {
    if (!article?.id) return;
    if (!ownerId) return alert("No se pudo determinar el owner_id del artículo.");

    const list = Array.from(files || []).filter(Boolean);
    if (!list.length) return;

    if (list.length > remainingSlots) {
      alert(`Solo puedes agregar ${remainingSlots} foto(s) más.`);
      return;
    }

    setAddingBusy(true);
    const res = await addArticleImages(article.id, list, ownerId);
    if (!res?.success) {
      alert(res?.error || "No se pudo agregar la(s) imagen(es)");
    } else {
      await refreshArticle(article.id);
      onUpdateSuccess?.();
    }
    setAddingBusy(false);
  };

  const handleDeleteImage = async (imageId) => {
    if (!imageId) return;
    const ok = confirm("¿Eliminar esta foto? (No se puede deshacer)");
    if (!ok) return;

    setImgBusyId(imageId);
    const res = await deleteArticleImage(imageId);
    if (!res?.success) {
      alert(res?.error || "No se pudo eliminar la imagen");
    } else {
      if (res.warning) alert(res.warning);
      await refreshArticle(article.id);
      onUpdateSuccess?.();
    }
    setImgBusyId(null);
  };

  const handleReplaceImage = async (imageId, file) => {
    if (!imageId || !file) return;
    if (!ownerId) return alert("No se pudo determinar el owner_id del artículo.");

    setImgBusyId(imageId);
    const res = await replaceArticleImage(imageId, file, ownerId);
    if (!res?.success) {
      alert(res?.error || "No se pudo reemplazar la imagen");
    } else {
      await refreshArticle(article.id);
      onUpdateSuccess?.();
    }
    setImgBusyId(null);
  };

  const inventoryArticle = fullArticle || article;
  const inventory = inventoryArticle?.inventory_limit != null && <SaleInventory key={inventoryArticle.id}
    article={inventoryArticle} onAcquireCredits={onAcquireCredits}
    onChange={updated=>{setFullArticle(previous=>({...previous,...updated}));onUpdateSuccess?.(updated);}} />;

  return (
    <div className="marketplace-overlay article-form-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Editar publicación" className="marketplace-surface marketplace-modal edit-article-dialog bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
        {/* Header */}
        <div className="marketplace-modal-header bg-forest-green p-6 flex justify-between items-center text-white">
          <h2 className="font-black uppercase tracking-widest text-lg">Editar Publicación</h2>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refreshArticle(article?.id)}
              className="p-2 rounded-xl hover:bg-white/10 transition disabled:opacity-50"
              disabled={imageBusy}
              title="Refrescar"
              aria-label="Refrescar"
            >
              {refreshBusy ? <Loader2 className="animate-spin" size={18} /> : <RefreshCw size={18} />}
            </button>

            <button onClick={onClose} disabled={imageBusy} aria-label="Cerrar edición" className="site-icon-close inline-flex items-center justify-center hover:rotate-90 transition-transform" type="button">
              <X size={24} />
            </button>
          </div>
        </div>

        {inventoryOnly ? <div className="p-6">{inventory}</div> : <form
          onSubmit={handleSubmit}
          className="p-8 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar"
        >
          {/* Preview grande */}
          <div className="w-full h-40 bg-gray-100 rounded-3xl overflow-hidden border border-gray-200">
            <img
              src={preview || FALLBACK_IMG}
              className="w-full h-full object-cover"
              alt="Preview"
              onError={(e) => {
                if (e.currentTarget.dataset.fallbackApplied) return;
                e.currentTarget.dataset.fallbackApplied = "1";
                e.currentTarget.src = FALLBACK_IMG;
              }}
            />
          </div>

          {preview && <div>
            <button type="button" className="rounded-lg border border-green-700 px-3 py-2 text-sm font-semibold text-green-800"
              onClick={()=>setEditingFrame(!editingFrame)}>{editingFrame?'Cerrar editor':'Personalizar portada'}</button>
            {editingFrame&&<div className="mt-3"><CoverFrameEditor src={preview} value={frame} onChange={setFrame}
              sticker={sticker} onStickerChange={setSticker}
              card={{title:formData.title,mode:formData.mode,price:formData.price,location:formData.city,condition:formData.conditionScore,isFeatured:!!(fullArticle||article)?.is_featured}}/></div>}
          </div>}
          {/* ✅ Gestión de fotos */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-black uppercase text-xs text-gray-700">Fotos (máx. 4)</h3>
              <span className="text-[10px] font-bold text-gray-400">{images.length}/4</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {images.map((img,index) => (
                <div
                  key={img.id}
                  className="relative rounded-2xl overflow-hidden border border-gray-200 bg-gray-50"
                >
                  <img
                    src={img.url || FALLBACK_IMG}
                    className="w-full h-36 object-cover"
                    alt={`Foto ${index+1}${index===0?' · Portada':''}`}
                    onError={(e) => {
                      if (e.currentTarget.dataset.fallbackApplied) return;
                      e.currentTarget.dataset.fallbackApplied = "1";
                      e.currentTarget.src = FALLBACK_IMG;
                    }}
                  />

                  <div className="absolute top-0 left-0 right-0 h-36 bg-black/20 flex items-end justify-between p-2">
                    <label
                      className="flex items-center gap-1 text-white text-[10px] font-black uppercase bg-white/15 px-2 py-2 rounded-xl cursor-pointer hover:bg-white/25 transition"
                      title="Reemplazar"
                    >
                      {imgBusyId === img.id ? (
                        <Loader2 className="animate-spin" size={14} />
                      ) : (
                        <Camera size={14} />
                      )}
                      Cambiar
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*"
                        disabled={imageBusy}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          handleReplaceImage(img.id, f);
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => handleDeleteImage(img.id)}
                      disabled={imageBusy}
                      className="flex items-center justify-center text-white bg-red-500/80 hover:bg-red-500 px-3 py-2 rounded-xl transition disabled:opacity-50"
                      title="Eliminar"
                      aria-label="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <PhotoOrderControls index={index} count={images.length} onMove={reorderPhotos} disabled={imageBusy}/>
                </div>
              ))}

              {Array.from({ length: remainingSlots }).map((_, idx) => (
                <label
                  key={`slot-${idx}`}
                  className="h-36 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 flex items-center justify-center cursor-pointer hover:border-forest-green transition"
                  title="Agregar foto"
                >
                  <div className="flex flex-col items-center gap-1 text-gray-400">
                    {addingBusy ? <Loader2 className="animate-spin" /> : <Plus />}
                    <span className="text-[10px] font-black uppercase">Agregar</span>
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*"
                    multiple={remainingSlots > 1}
                    disabled={imageBusy || remainingSlots === 0}
                    onChange={(e) => {
                      handleAddImages(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              ))}
            </div>

            <p className="text-[10px] text-gray-400 mt-2">
              Puedes eliminar, cambiar o agregar fotos hasta completar 4. Usa las flechas para ordenar: la primera será la portada. El nuevo orden se aplica al guardar los cambios.
            </p>
          </div>

          {orderChanged&&<p className="text-sm text-forest-green" role="status">Tienes un nuevo orden de fotos pendiente de guardar.</p>}
          {inventory}
          <ArticleFields previous={getEditableArticle(fullArticle || article)} formData={formData} setFormData={setFormData} categories={categories} preserveLocation lockIdentity={(fullArticle || article)?.inventory_limit != null}
            disabled={refreshBusy || loading || addingBusy || !!imgBusyId} lockMode />
          {Object.hasOwn(fullArticle ?? {}, 'faq') && <ArticleFaqEditor faq={formData.faq}
            onChange={faq=>setFormData(previous=>({...previous,faq}))} disabled={imageBusy} />}
          {/* Guardar */}
          <button
            type="submit"
            disabled={loading || addingBusy || !!imgBusyId || refreshBusy}
            className="w-full bg-forest-green text-white p-4 rounded-2xl font-black uppercase tracking-widest hover:brightness-110 transition disabled:opacity-50 flex justify-center items-center gap-2"
          >
            {loading ? <Loader2 className="animate-spin" /> : "Guardar Cambios"}
          </button>
        </form>}
      </div>
    </div>
  );
}
