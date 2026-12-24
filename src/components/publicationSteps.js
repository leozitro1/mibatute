import { articleFaqIssue } from './articleFaq.js';
import { taxonomyError } from '../data/productTaxonomy.js';
import {isValidSalePrice, SALE_PRICE_ERROR} from '../config/salePrice.js';
import { LOCATIONS } from '../data/locations.js';
import {validatePublicationText,locationReferenceIssue,attributeIssue} from './articleValidation.js';

export const PUBLICATION_STEPS = [
  { label:'Tipo', title:'¿Qué quieres publicar?', hint:'Elige un tipo de publicación para continuar.' },
  { label:'Fotos', title:'Muéstralo tal como está', hint:'Agrega entre 1 y 4 fotos reales. La primera será la portada. No incluyas datos de contacto.' },
  { label:'Artículo', title:'Cuéntanos qué vas a publicar', hint:'Describe su estado con honestidad, especialmente si tiene daños o sirve para repuestos.' },
  { label:'Ubicación', title:'¿Dónde se puede recoger?', hint:'Publicamos ciudad, localidad y la referencia general que agregues. La dirección exacta se acuerda después por el chat.' },
  { label:'Preguntas y respuestas frecuentes', title:'Preguntas y respuestas frecuentes', hint:'Paso opcional' },
  { label:'Revisión', title:'Revisa antes de publicar', hint:'Comprueba las fotos, los datos y si tu publicación requiere un crédito.' },
];

export function publicationStepError(step,{selectedMode,formData,files,categories,locations=LOCATIONS,rules=[]}) {
  if(step===0)return ['venta','donacion'].includes(selectedMode)?'':'Elige Venta o Donación para continuar.';
  if(step===1)return files.length>=1&&files.length<=4?'':'Agrega entre 1 y 4 fotos para continuar.';
  if(step===2){
    if(!formData.title.trim())return 'Escribe un título para tu artículo.';
    const category=categories.find(item=>item.key===formData.category);
    if(!category||!category.subs.includes(formData.subcategory))return 'Selecciona una categoría y subcategoría válidas.';
    if(selectedMode==='venta'&&!isValidSalePrice(formData.price))return SALE_PRICE_ERROR;
    const attributesIssue=taxonomyError(categories,formData,value=>attributeIssue(value,rules));
    if(attributesIssue)return attributesIssue;
    if(!formData.description.trim())return 'Describe el artículo, su estado y los detalles que debe conocer quien lo recibe.';
    return validatePublicationText(formData.title,formData.description,rules)||'';
  }
  if(step===3){
    if(!locations[formData.city])return 'Selecciona una ciudad.';
    if(!locations[formData.city].includes(formData.locality))return 'Selecciona una localidad de esa ciudad.';
    return locationReferenceIssue(formData.locationReference,rules)||'';
  }
  if(step===4)return articleFaqIssue(formData.faq ?? [],rules);
  return '';
}
