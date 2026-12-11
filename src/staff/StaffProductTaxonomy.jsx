import { useEffect, useState } from 'react';
import { ChevronDown, Package, Plus, Save } from 'lucide-react';
import { staffRpc } from './staffClient.js';
import { productIcons } from '../data/productIcons.js';
import { categoryFields, taxonomyError } from '../data/productTaxonomy.js';
import { refreshProductTaxonomy } from '../data/useProductTaxonomy.js';
import ProductAttributeFields from '../components/ProductAttributeFields.jsx';
import StaffPublicationPicker from './StaffPublicationPicker.jsx';
import StaffSettingsPanel from './StaffSettingsPanel.jsx';

const fieldTypes = { text: 'Texto', number: 'Número', select: 'Selector', multiple: 'Opción múltiple', boolean: 'Sí o no' };
const blank = { id:'', name:'', position:100, active:true, icon:'Package', condition_mode:'required', attributes:[] };

export default function StaffProductTaxonomy() {
  const [data,setData] = useState(null);
  const [selection,setSelection] = useState({ kind:'category', id:'', parent:'' });
  const [draft,setDraft] = useState(blank);
  const [destination,setDestination] = useState('');
  const [article,setArticle] = useState(null);
  const [attributes,setAttributes] = useState({});
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const categories = data?.categories || [];
  const parent = categories.find(row => row.id === selection.parent);
  const targets = categories.filter(c=>c.active).flatMap(c=>c.children.filter(s=>s.active).map(s=>({...s,parent:c})));
  const target = targets.find(s=>s.id===destination);
  const formTaxonomy = categories.map(c=>({...c,key:c.filter_key,children:c.children.map(s=>({...s,key:s.filter_key}))}));
  const targetFields = target ? categoryFields(formTaxonomy,target.parent.filter_key,target.filter_key) : [];

  useEffect(() => {
    let active=true;
    staffRpc('staff_product_taxonomy').then(result=>{if(active)setData(result);})
      .catch(failure=>{if(active)setError(failure.message);});
    return ()=>{active=false;};
  },[]);

  function select(kind,id,parentId='') {
    const row=kind==='category' ? categories.find(c=>c.id===id) : categories.find(c=>c.id===parentId)?.children.find(s=>s.id===id);
    setSelection({ kind,id,parent:parentId });
    setDraft(row || { ...blank, icon:kind==='subcategory'?'':'Package', attributes:[] });
    setError('');setNotice('');
  }

  async function change(rpc,args,success) {
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try {
      const result=await staffRpc(rpc,args);
      setData(result);setNotice(success);
      await refreshProductTaxonomy(true);
    } catch(failure) { setError(failure.message || 'No se pudo guardar.'); }
    finally { setBusy(false); }
  }

  function updateField(id, patch) {
    setDraft(previous=>({...previous,attributes:previous.attributes.map(field=>field.id===id?{...field,...patch}:field)}));
  }

  function save(event) {
    event.preventDefault();
    void change('staff_save_product_taxonomy',{ p_kind:selection.kind, p_data:{
      ...draft,id:selection.id,category_id:selection.parent,
      attributes:draft.attributes.map(({ optionText,...field })=>({
        ...field, ...(['select','multiple'].includes(field.type)&&optionText!=null
          ? { options:optionText.split('\n').map(value=>value.trim()).filter(Boolean) } : {}),
      })),
    } },'Taxonomía guardada.');
  }

  function reassign(event) {
    event.preventDefault();
    if(!target || !article)return;
    const problem=taxonomyError(formTaxonomy.map(row=>({...row,condition:'none'})),{
      category:target.parent.filter_key,subcategory:target.filter_key,catalogAttributes:attributes,
    });
    if(problem){setError(problem);return;}
    void change('staff_reassign_product_category',{p_article:article.id,p_subcategory:destination,p_attributes:attributes},'Publicación reasignada.');
  }

  return <StaffSettingsPanel title="Categorías de productos" icon={Package}>
    {error && <p role="alert" className="staff-settings-feedback">{error}</p>}
    {notice && <p role="status" className="staff-settings-feedback">{notice}</p>}
    {!data && !error && <p role="status">Cargando categorías…</p>}
    {data && <>
      <div className="staff-settings-fields">
        <label>Categoría<select value={selection.kind==='category'?selection.id:selection.parent}
          disabled={busy} onChange={event=>select('category',event.target.value)}>
          <option value="">Nueva categoría</option>
          {categories.map(c=><option key={c.id} value={c.id}>{c.name} ({c.total}){c.active?'':' · Inactiva'}</option>)}
        </select></label>
        {(selection.kind==='category' ? selection.id : selection.parent) && <label>Subcategoría<select disabled={busy} value={selection.kind==='subcategory'?selection.id:'__parent'}
          onChange={event=>{
            const id=selection.kind==='category'?selection.id:selection.parent;
            if(event.target.value==='__parent') select('category',id); else select('subcategory',event.target.value,id);
          }}>
          <option value="__parent">Editar categoría principal</option><option value="">Nueva subcategoría</option>
          {(parent || categories.find(c=>c.id===selection.id))?.children.map(s=><option key={s.id} value={s.id}>{s.name} ({s.total}){s.active?'':' · Inactiva'}</option>)}
        </select></label>}
      </div>
      <form onSubmit={save} className="staff-settings-stack staff-settings-subsection">
        <fieldset disabled={busy} className="staff-settings-fields">
          <legend>{selection.id?'Editar':'Crear'} {selection.kind==='category'?'categoría':'subcategoría'}</legend>
          <label>Nombre<input value={draft.name} required maxLength={100} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
          <label>Icono<select value={draft.icon || ''} onChange={event=>setDraft({...draft,icon:event.target.value})}>{selection.kind==='subcategory' && <option value="">Sin icono</option>}{Object.keys(productIcons).map(key=><option key={key}>{key}</option>)}</select></label>
          {selection.kind==='category' && <label>Condición<select value={draft.condition_mode} onChange={event=>setDraft({...draft,condition_mode:event.target.value})}>
              <option value="required">Obligatoria</option><option value="optional">Opcional</option><option value="none">No aplica</option></select></label>}
          <label className="staff-settings-number staff-settings-short">Orden<input type="number" value={draft.position} required step={1} onChange={event=>setDraft({...draft,position:Number(event.target.value)})}/></label>
          <label className="staff-settings-check"><input type="checkbox" checked={draft.active} onChange={event=>setDraft({...draft,active:event.target.checked})}/> Activa</label>
        </fieldset>
        <fieldset disabled={busy} className="staff-settings-stack">
          <legend>Atributos específicos</legend>
          {draft.attributes.map(field=><div key={field.id} className="staff-settings-fields staff-settings-attribute">
            <label>Nombre del atributo<input required value={field.name} onChange={event=>updateField(field.id,{name:event.target.value})}/></label>
            <label>Tipo<select value={field.type} onChange={event=>updateField(field.id,{type:event.target.value})}>
              {Object.entries(fieldTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
            <label>Unidad<input value={field.unit || ''} onChange={event=>updateField(field.id,{unit:event.target.value})}/></label>
            <label className="staff-settings-number staff-settings-short">Orden<input type="number" min={0} value={field.position ?? 0} onChange={event=>updateField(field.id,{position:Number(event.target.value)})}/></label>
            {['select','multiple'].includes(field.type) && <label>Una opción por línea<textarea value={field.optionText ?? (field.options || []).join('\n')}
              required onChange={event=>updateField(field.id,{optionText:event.target.value})}/></label>}
            <label className="staff-settings-check"><input type="checkbox" checked={field.required === true} onChange={event=>updateField(field.id,{required:event.target.checked})}/> Obligatorio</label>
            <label className="staff-settings-check"><input type="checkbox" checked={field.active !== false} onChange={event=>updateField(field.id,{active:event.target.checked})}/> Activo</label>
          </div>)}
          {selection.kind === 'subcategory' && parent && <label className="staff-settings-field">Personalizar atributo heredado
            <select value="" disabled={draft.attributes.length >= 18} onChange={event => {
              const inherited = parent.attributes.find(field => field.id === event.target.value);
              if (inherited) setDraft(previous => ({ ...previous, attributes: [...previous.attributes, inherited] }));
            }}>
              <option value="">Selecciona un atributo</option>
              {parent.attributes.filter(field => !draft.attributes.some(local => local.id === field.id))
                .map(field => <option key={field.id} value={field.id}>{field.name}</option>)}
            </select>
          </label>}
          <button className="staff-button justify-self-start" type="button" disabled={draft.attributes.length>=18} onClick={()=>setDraft(previous=>({...previous,
            attributes:[...previous.attributes,{ id:crypto.randomUUID(),name:'',type:'text',active:true,required:false,position:(previous.attributes.length+1)*10 }],
          }))}><Plus size={16} aria-hidden="true"/> Agregar atributo</button>
        </fieldset>
        <div className="staff-settings-actions"><button className="staff-button staff-button-primary" type="submit" disabled={busy}><Save size={16} aria-hidden="true"/> Guardar {selection.kind==='category'?'categoría':'subcategoría'}</button></div>
      </form>
      <details className="staff-settings-disclosure">
        <summary>Reasignar una publicación · {data.reviewCount} por revisar <ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="staff-settings-stack">
          <StaffPublicationPicker selected={article} onSelect={setArticle} recent={data.review} disabled={busy} />
          <form onSubmit={reassign} className="staff-settings-stack">
            <label className="staff-settings-field">Categoría de destino<select value={destination} required disabled={busy} onChange={event=>{setDestination(event.target.value);setAttributes({});}}>
              <option value="">Selecciona…</option>
              {targets.map(row=><option key={row.id} value={row.id}>{row.parent.name} · {row.name}</option>)}
            </select></label>
            <ProductAttributeFields fields={targetFields} values={attributes} disabled={busy}
              onChange={(id,value)=>setAttributes(previous=>({...previous,[id]:value}))}/>
            <div className="staff-settings-actions"><button className="staff-button staff-button-primary" type="submit" disabled={busy || !article}>Reasignar publicación</button></div>
          </form>
        </div>
      </details>
    </>}
  </StaffSettingsPanel>;
}
