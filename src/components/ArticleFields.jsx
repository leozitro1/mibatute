import {CreateOffer} from './Offers.jsx';
import { categoryFields } from '../data/productTaxonomy.js';
import ProductAttributeFields from './ProductAttributeFields.jsx';
import ArticleSizeField from "./ArticleSizeField.jsx";
import StyledSelect from "./StyledSelect.jsx";
import { useId } from "react";
import useLocations from "../data/useLocations.js";
import {publicationTextIssue,locationReferenceIssue,PUBLICATION_CONTACT_NOTICE} from './articleValidation.js';
import usePublicationRules from './usePublicationRules.js';

import { productCondition } from "./productCondition.js";
import "./ProductCondition.css";



export default function ArticleFields({ previous, formData, setFormData, categories, disabled = false, lockMode = false, section = 'all', hideMode = false, preserveLocation = false, lockIdentity = false }) {
  const { LOCATIONS } = useLocations();
  const fieldId = useId();
  const CATEGORY_TREE = categories;
  const CATEGORY_OPTIONS = categories.filter(c => c.subs.length);
  const active = categories.find(c => c.key === formData.category);
  const conditionMode = active?.condition || 'required';
  const attributes = categoryFields(categories, formData.category, formData.subcategory);
  const getSubsForCategory = (tree, category) => tree.find(c => c.key === category)?.subs || [];
  const subOptions = getSubsForCategory(categories, formData.category);
  const localities = LOCATIONS[formData.city] || [];
  const condition = productCondition(formData.conditionScore) || productCondition(8);
  const rules=usePublicationRules();
  const titleError=previous?.title!==formData.title&&publicationTextIssue(formData.title,rules);
  const referenceError=locationReferenceIssue(formData.locationReference,rules);
  const descError=previous?.description!==formData.description&&publicationTextIssue(formData.description,rules);
  return <div className="space-y-4">
            <p id={`${fieldId}-contact-policy`} className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">{PUBLICATION_CONTACT_NOTICE}</p>
            {section!=='location'&&<>
            {/* Título */}
            <div>
              <label htmlFor={`${fieldId}-title`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">¿Qué quieres publicar?</label>
              <input id={`${fieldId}-title`}
                required
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                type="text"
                maxLength={160}
                aria-describedby={`${fieldId}-contact-policy${titleError?' '+fieldId+'-title-error':''}`}
                aria-invalid={!!titleError}
                placeholder="Ej: Licuadora funcionando / repuestos..."
                className="w-full border-2 border-gray-100 rounded-xl p-3 outline-none focus:border-forest-green"
                disabled={disabled || lockIdentity}
              />
              {titleError&&<p id={`${fieldId}-title-error`} role="status" className="mt-1 text-xs text-red-700">{titleError}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Categoría (macro) */}
              <div>
                <label htmlFor={`${fieldId}-category`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Categoría</label>
                <select id={`${fieldId}-category`}
                  value={formData.category}
                  onChange={(e) => {
                    const nextCategory = e.target.value;
                    const subs = getSubsForCategory(CATEGORY_TREE, nextCategory);
                    setFormData((prev) => ({
                      ...prev,
                      category: nextCategory,
                      subcategory: subs[0] || "",
                      catalogAttributes: {},
                      conditionScore: categories.find(c => c.key === nextCategory)?.condition === 'optional' ? null : prev.conditionScore ?? 8,
                    }));
                  }}
                  className="w-full border-2 border-gray-100 rounded-xl p-3 outline-none"
                  disabled={disabled || lockIdentity}
                >
                  {!active && formData.category && <option value={formData.category}>{formData.category}</option>}
                  {CATEGORY_OPTIONS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
              </div>

              {/* Subcategoría */}
              <div>
                <label htmlFor={`${fieldId}-subcategory`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Subcategoría</label>
                <select id={`${fieldId}-subcategory`}
                  value={formData.subcategory}
                  onChange={(e) => setFormData({ ...formData, subcategory: e.target.value, catalogAttributes: {} })}
                  className="w-full border-2 border-gray-100 rounded-xl p-3 outline-none"
                  disabled={disabled || lockIdentity}
                >
                  {formData.subcategory && !subOptions.includes(formData.subcategory) && <option>{formData.subcategory}</option>}
                  {subOptions.map(key => <option key={key} value={key}>{active?.children?.find(child => child.key === key)?.label || key}</option>)}
                </select>
              </div>
            </div>
            <p className="text-xs text-gray-500">Publica productos físicos. Los servicios, inmuebles, arriendos y vehículos motorizados completos y animales vivos no están permitidos.</p>

            <ProductAttributeFields fields={attributes} values={formData.catalogAttributes} disabled={disabled || lockIdentity}
              onChange={(id,value) => setFormData(previous => ({ ...previous, catalogAttributes: { ...previous.catalogAttributes, [id]: value } }))} />
            {/* Modo + precio */}
            {(!hideMode||formData.mode==='venta')&&<div className={hideMode?"grid grid-cols-1 gap-4":"grid grid-cols-1 sm:grid-cols-2 gap-4"}>
              {!hideMode&&<div>
                <label htmlFor={`${fieldId}-mode`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Tipo</label>
                <select id={`${fieldId}-mode`}
                  value={formData.mode}
                  onChange={(e) => {
                    const m = e.target.value;
                    setFormData((prev) => ({ ...prev, mode: m, price: m === "venta" ? prev.price : "" }));
                  }}
                  className="w-full border-2 border-gray-100 rounded-xl p-3 outline-none"
                  disabled={disabled || lockMode}
                >
                  <option value="venta">Venta</option>
                  <option value="donacion">Donación</option>
                </select>
              </div>}

              {(!hideMode||formData.mode==='venta')&&<div>
                <label htmlFor={`${fieldId}-price`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Precio (solo si es venta)</label>
                <input id={`${fieldId}-price`}
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                  type="number"
                  min="0" step="any"
                  placeholder="Ej: 20000"
                  className="w-full border-2 border-gray-100 rounded-xl p-3 outline-none"
                  disabled={disabled || formData.mode !== "venta"}
                />
              </div>}
            {hideMode&&<CreateOffer form={formData} change={setFormData}/>}
            </div>}

            </>}
            {section!=='details'&&<>
            {/* Ciudad / localidad */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${fieldId}-city`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Ciudad</label>
                <StyledSelect id={`${fieldId}-city`}
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value, locality: "", locationReference: "" })}
                  className="w-full border-2 border-gray-100 rounded-xl p-3 outline-none"
                  disabled={disabled}
                >
                  <option value="">Selecciona...</option>
                  {preserveLocation && formData.city && !LOCATIONS[formData.city] && <option value={formData.city}>{formData.city} (inactiva)</option>}
                  {Object.keys(LOCATIONS).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </StyledSelect>
              </div>

              <div>
                <label htmlFor={`${fieldId}-locality`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Localidad</label>
                <select id={`${fieldId}-locality`}
                  value={formData.locality}
                  onChange={(e) => setFormData({ ...formData, locality: e.target.value, locationReference: "" })}
                  className="w-full border-2 border-gray-100 rounded-xl p-3 outline-none"
                  disabled={disabled || !formData.city}
                >
                  <option value="">Selecciona...</option>
                  {preserveLocation && formData.locality && !localities.includes(formData.locality) && <option value={formData.locality}>{formData.locality}</option>}
                  {localities.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor={`${fieldId}-location-reference`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Barrio o cerca de: <span className="font-normal normal-case">(obligatorio)</span></label>
              <input id={`${fieldId}-location-reference`} type="text" required maxLength={100}
                value={formData.locationReference || ''} disabled={disabled}
                onChange={event => setFormData(previous => ({...previous,locationReference:event.target.value}))}
                placeholder="Ej.: cerca al centro comercial Hayuelos"
                aria-describedby={`${fieldId}-reference-help${referenceError?' '+fieldId+'-reference-error':''}`} aria-invalid={!!referenceError}
                className="article-location-reference w-full border-2 border-gray-100 rounded-xl p-3 outline-none focus:border-forest-green" />
              <p id={`${fieldId}-reference-help`} className="mt-1 text-xs text-gray-500">Máximo 100 caracteres. Usa una referencia general, evita escribir tu dirección exacta.</p>
              {referenceError&&<p id={`${fieldId}-reference-error`} role="status" className="mt-1 text-xs text-red-700">{referenceError}</p>}
            </div>

            </>}
            {section!=='location'&&<>
            {/* Condición */}
            {conditionMode === 'optional' && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={formData.conditionScore != null} disabled={disabled || lockIdentity}
                onChange={event => setFormData(previous => ({ ...previous, conditionScore: event.target.checked ? 8 : null }))} />
              Indicar la condición del producto</label>}
            {conditionMode !== 'none' && (conditionMode !== 'optional' || formData.conditionScore != null) && <div style={{ '--condition-color': condition.color }}>
              <label htmlFor={`${fieldId}-conditionScore`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Estado del producto (1-10)</label>
              <input id={`${fieldId}-conditionScore`}
                type="range"
                min="1"
                max="10"
                step="1"
                value={condition.score}
                onChange={(e) => setFormData({ ...formData, conditionScore: Number(e.target.value) })}
                className="product-condition-slider"
                style={{ accentColor: condition.color }}
                aria-valuetext={`${condition.score} de 10: ${condition.label}. ${condition.description}`}
                aria-describedby={`${fieldId}-condition-guide`}
                disabled={disabled || lockIdentity}
              />
              <div className="product-condition-endpoints" aria-hidden="true"><span>1 · Muy deteriorado</span><span>10 · Nuevo</span></div>
              <div id={`${fieldId}-condition-guide`} className="product-condition-guide" aria-live="polite" aria-atomic="true">
                <strong>{condition.score}/10 · {condition.label}</strong>
                <p>{condition.description}</p>
                <small>Describe las fallas y muéstralas en las fotos. El estado es informado por quien publica.</small>
              </div>
            </div>

            }
            <ArticleSizeField value={formData.sizeClass || ''} name={`${fieldId}-size`} onChange={sizeClass => setFormData(previous => ({ ...previous, sizeClass }))} disabled={disabled} />

            {/* Descripción */}
            <div>
              <label htmlFor={`${fieldId}-description`} className="block text-[10px] font-black text-gray-400 uppercase mb-1">Descripción</label>
              <textarea id={`${fieldId}-description`} maxLength={4000} aria-describedby={`${fieldId}-contact-policy`} aria-invalid={!!descError}
                value={formData.description}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData({ ...formData, description: val });
                }}
                placeholder="Describe el artículo, estado, detalles..."
                className={`w-full border-2 rounded-xl p-3 outline-none min-h-[110px] ${
                  descError ? "border-red-400 focus:ring-2 focus:ring-red-300" : "border-gray-100"
                }`}
                disabled={disabled}
              />
              {descError && (
                <p className="mt-1 text-xs font-bold text-red-600 flex items-start gap-1">
                  <span>⛔</span>
                  <span>{descError}</span>
                </p>
              )}
            </div>
            </>}

  </div>;
}
