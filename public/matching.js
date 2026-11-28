import {comparisonInspector,workshopPlan} from './color-space.js';
import {differences,displayLab} from './instrument.js';
import {encodeFile,loadExcel} from './catalog-import.js';
import {corrections,formulations,linkInventory,localCorrections,lotCost,mixture,positive,processFields,readLab,scale,spectrum,technologies} from './lab-model.js';
import {assessReference,comparison,finishEffect,finishes,labText,matchingFinish,metrics,origins,reflectanceLab,substrates} from './matching-model.js';

export function createMatching({state,esc,field,btn,api,refresh,toast,modal,download}){
 const tabs=['Nueva igualación','Formulación','Compensación de acabados','Laboratorio cromático','Diagnóstico','Pruebas experimentales','Catálogo de tintas','Caracterización de barnices','Historial','Reportes'];
 const lights=['D50','D65','D55','D75','A','F2','F11'];
 const own=kind=>state.records.filter(r=>r.kind===kind&&r.owner===state.user?.id&&r.status!=='Archivada');
 const records=()=>own('igualacion');
 const allTrials=()=>own('igualacion-prueba');
 const formulas=()=>own('formulas').filter(r=>r.status!=='Rechazada');
 const inks=()=>linkInventory(own('tintas').map(r=>({...r,value:{...r.value,available:r.value.available!==false&&!r.value.inactive}})),own('inventario'));
 const canEdit=()=>!['operador','estudiante'].includes(state.user.role);
 const work=()=>document.querySelector('#matching-workbench');
 let current=0, tab=0;
 const get=()=>records().find(r=>r.id===current);
 const history=()=>allTrials().filter(r=>r.value.matchId===current).sort((a,b)=>a.id-b.id);
 const completed=()=>history().filter(r=>r.value.final&&sameRun(r.value));
 const sameRun=v=>JSON.stringify(v.target)===JSON.stringify(get()?.value.target)&&JSON.stringify(v.process)===JSON.stringify(get()?.value.process);
 const notice=text=>'<p class="notice">'+esc(text)+'</p>';
 const save=label=>'<div class="form-actions"><button class="primary">'+esc(label)+'</button></div><p class="error" role="alert"></p><div class="result" hidden></div>';
 const form=(task,body,label)=>'<form data-match-form="'+task+'">'+body+save(label)+'</form>';
 const grid=body=>'<div class="form-grid">'+body+'</div>';
 const options=(key,label,items,value,required=false)=>'<label class="field">'+esc(label)+'<select name="'+key+'" '+(required?'required':'')+'><option value="">Seleccionar</option>'+
  items.map(r=>'<option value="'+r.id+'" '+(String(r.id)===String(value)?'selected':'')+'>'+esc(r.title)+'</option>').join('')+'</select></label>';
 const fields=(specs,values={})=>specs.map(([name,label,type])=>field(name,label,type,values[name])).join('');
 const triplet=(stem,label,values=[],labels=['L*','a*','b*'])=>'<fieldset class="match-triplet"><legend>'+esc(label)+'</legend>'+grid(labels.map((key,i)=>field(stem+i,key,'number',values?.[i]??'')).join(''))+'</fieldset>';
 function read(values,stem,format='CIELAB',required=false){
  const parts=[0,1,2].map(i=>values[stem+i]??'');
  if(!required&&parts.every(x=>x===''))return null;
  if(parts.some(x=>x===''))throw new Error('Completa las tres coordenadas de '+stem+'.');
  return readLab(parts.join(', '),format);
 }
 const processSpecs=[
  ['materialCode','Código, color y tratamiento del material'],['whitePlate','Blanco cubriente o respaldo blanco'],['packageColor','Color del envase'],
  ['anilox','Código del anilox de tinta'],['lineature','Lineatura de tinta (LPI)','number'],['nominalBcm','BCM nominal de tinta','number'],['bcm','BCM real de tinta','number'],
  ...processFields.filter(([key])=>['speed','viscosity','ph','temperature','machine','transfer','drying','geometry','backing'].includes(key)),
  ['inkState','Espuma, evaporación, sedimento, contaminación o dispersión','textarea']
 ];
 const substrateSpecs=[['opacity','Opacidad (%)','number'],['whiteness','Blancura (valor y método)'],['substrateGloss','Brillo del sustrato (valor y geometría)'],
  ['absorption','Absorción (valor y método)'],['surfaceEnergy','Tratamiento superficial (dinas/cm)','number'],['brighteners','Blanqueadores ópticos',['Desconocido','Presentes','Ausentes']]];
 const finishSpecs=[['finishCode','Marca y código del acabado'],['finishLot','Lote del acabado'],['finishTechnology','Tecnología del acabado'],['finishAnilox','Anilox de acabado'],
  ['finishLpi','Lineatura de acabado (LPI)','number'],['finishBcm','BCM nominal de acabado','number'],['finishReal','BCM real de acabado','number'],
  ['finishViscosity','Viscosidad, unidad y copa'],['gloss','Brillo y geometría'],['finishCure','Secado o curado'],['finishThickness','Espesor del acabado (µm)','number']];
 const measuredLabel=(v,key)=>v[key]?labText(v[key]):'—';
 const spectrumText=points=>points?.map(pair=>pair.join(', ')).join('\n')||'';
 const method=v=>metrics[v.metric];
 const score=(v,lab)=>comparison(v.target,lab,v.metric);
 function setup(){
  const record=get(),v=record?.value||{},p=v.process||{};
  const [light,observer]=(p.illuminant||'D50 / 2°').split(' / ');
  const comparable=v.origin==='Patrón físico autorizado'&&v.patternMaterial&&v.patternMaterial===p.substrate&&p.geometry&&p.backing;
  const confidence=comparable?'Referencia documentada para el mismo sustrato':
   v.targetMode==='Calculado a partir de reflectancia'?'Referencia calculada. Confirma con la muestra física':
   'Referencia provisional. Verifica origen, soporte y condiciones de observación';
  return form('project',grid(field('title','Nombre o código Pantone','text',record?.title,true)+
   field('customer','Cliente','text',v.customer)+field('product','Código del producto','text',v.product)+
   field('origin','Origen del patrón',origins,v.origin||'Patrón físico autorizado')+field('patternMaterial','Material del patrón','text',v.patternMaterial)+
   field('targetFormat','Formato del objetivo',['CIELAB','CIELCh'])+field('tolerance','Tolerancia acordada','number',v.tolerance??'',true)+
   field('metric','Método',metrics,metrics[v.metric])+field('family','Familia cromática','text',p.family)+
   options('formulaId','Fórmula histórica',formulas(),p.formulaId))+
   triplet('objetivo','Color objetivo',v.targetMode==='Calculado a partir de reflectancia'?null:v.target)+
   '<details><summary>Datos espectrales y fotografía</summary>'+grid(field('reflectance','Reflectancia del objetivo (nm, % por línea)','textarea',spectrumText(v.reflectance))+
   '<label class="field">Fotografía de referencia<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label>')+
   notice('La fotografía documenta el aspecto. Las coordenadas medidas son la referencia de cálculo.')+(v.photo?'<img class="match-photo" src="/api/match-photo?id='+record.id+'" alt="Fotografía de referencia">':'')+'</details>'+
   '<h3>Sustrato y condiciones de impresión</h3>'+grid(field('substrate','Sustrato',substrates,p.substrate)+field('technology','Tecnología de tinta',technologies,p.technology)+
   field('light','Iluminante',lights,light)+field('observer','Observador',['2°','10°'],observer)+field('condition','Condición del instrumento',['M0','M1','M2','M3'],p.condition||'M1'))+
   '<details><summary>Propiedades del sustrato y proceso</summary>'+triplet('sustrato','Material sin imprimir',v.substrateLab)+grid(
   options('roller','Consultar anilox de tinta',own('anilox'))+fields([...substrateSpecs,...processSpecs],p))+'</details>'+
   '<h3>Acabado final</h3>'+grid(field('finish','Acabado',finishes,p.finish))+
   '<div data-finish-process '+(!p.finish||p.finish===finishes[0]?'hidden':'')+'>'+grid(options('finishRoller','Consultar anilox de acabado',own('anilox'))+fields(finishSpecs,p))+'</div>'+
   (v.target?notice(confidence)+assessReference(v).map(notice).join(''):''),
   record?'Guardar condiciones':'Crear igualación');
 }
 function finish(){
  const v=get().value;
  if(v.process.finish===finishes[0])return notice('Seleccionaste sin barniz. Registra la medición del producto terminado directamente en Pruebas experimentales.');
  const profiles=matchingFinish(v,allTrials());
  return '<h3>Compensación del acabado</h3>'+notice('Usa la misma tinta y sustrato en dos porciones equivalentes. Mide una antes y otra después de acabar con idéntica geometría, fondo e iluminante.')+
   (profiles.length?'<p>Pruebas comparables verificadas disponibles: '+profiles.length+'.</p>'+profiles.slice(-5).reverse().map(r=>
   '<div class="record-row"><span>'+esc(r.title)+'</span>'+btn('Calcular con esta prueba','data-match-profile="'+r.id+'"')+'</div>').join(''):
   notice('Para generar un perfil reutilizable registra el lote y aporte del acabado, la fórmula, familia, anilox de tinta, BCM y condiciones completas de medición.'))+
   form('finish',triplet('antes','Tinta antes del acabado')+triplet('acabado','Tinta después del acabado')+
    grid(field('trialTitle','Nombre de la prueba')+field('verified','Misma película y condiciones; par comprobado','checkbox')),'Calcular compensación y guardar prueba');
 }
 function characterization(){
  const v=get().value, rows=allTrials().filter(r=>r.value.before&&r.value.after&&r.value.process?.finish!==finishes[0]);
  const compatible=new Set(matchingFinish(v,rows).map(r=>r.id));
  return '<h3>Caracterización de barnices y acabados</h3>'+notice('Para agregar un par medido usa Compensación de acabados o Pruebas experimentales.')+
   (rows.length?'<div class="table-scroll"><table class="table"><thead><tr><th>Prueba</th><th>Acabado y lote</th><th>Material</th><th>ΔL*, Δa*, Δb*</th><th>Uso en esta igualación</th></tr></thead><tbody>'+
    rows.slice().reverse().map(({id,title,value:t})=>{
     const effect=finishEffect(t.target,t.before,t.after,t.metric);
     return '<tr><td>'+esc(title)+'</td><td>'+esc([t.process.finish,t.process.finishCode,t.process.finishLot].filter(Boolean).join(' · '))+'</td><td>'+
      esc(t.process.substrate)+'</td><td>'+labText(effect.shift)+'</td><td>'+
      (compatible.has(id)?btn('Consultar compensación','data-match-profile="'+id+'"'):t.verified?'Otra combinación':'Pendiente de verificación')+'</td></tr>';
    }).join('')+'</tbody></table></div>':notice('Todavía no hay pares de acabado en tu historial.'));
 }
 function spectrals(trial){
  const swatches=[['Objetivo',get().value.reflectance],['Sin acabado',trial.beforeSpectrum],['Con acabado',trial.afterSpectrum],['Prueba ajustada',trial.adjustedSpectrum],['Producto final',trial.finalSpectrum]].filter(([,points])=>points?.length>1);
  if(!swatches.length)return '';
  const colors=['#48e9d6','#ff7fc8','#e6b57d','#aaa4ff','#74c4ff'];
  return '<figure class="lab-spectrum"><svg viewBox="0 0 500 155" role="img" aria-label="Curvas de reflectancia"><path d="M27 9V128H477" fill="none" stroke="currentColor"/>'+
   swatches.map(([label,points],i)=>'<polyline fill="none" stroke="'+colors[i]+'" stroke-width="2" points="'+points.map(([nm,pct])=>[27+(nm-360)*450/470,128-pct*1.19].join(',')).join(' ')+'"><title>'+label+'</title></polyline>').join('')+
   '<text x="27" y="145">360 nm</text><text x="440" y="145">830 nm</text></svg><figcaption>'+swatches.map(([label],i)=>'<span style="color:'+colors[i]+'">'+label+'</span>').join('')+'</figcaption></figure>';
 }
 function shiftMarkup(v,effect){
  const words=[['más oscura','más clara'],['más verdosa','más rojiza'],['más azulada','más amarillenta']];
  const directions=effect.shift.flatMap((n,i)=>Math.abs(n)<.005?[]:[words[i][n>0?0:1]]);
  const signed=n=>(n>=0?'+':'')+n.toFixed(3);
  return '<p><strong>Cambio del acabado</strong> · ΔL* '+signed(effect.shift[0])+' · Δa* '+signed(effect.shift[1])+' · Δb* '+signed(effect.shift[2])+
   ' · ΔC* '+signed(effect.chroma)+' · Δh° '+(effect.hue==null?'indefinido':signed(effect.hue))+'</p>'+
   '<p>El acabado desplaza la lectura '+(effect.shift.flatMap((n,i)=>Math.abs(n)<.005?[]:[words[i][n<0?0:1]]).join(', ')||'sin cambios apreciables')+'.</p>'+
   '<p>'+method(v)+' antes '+effect.before.toFixed(2)+' · después '+effect.after.toFixed(2)+'</p>'+
   (effect.feasible?'<p><strong>Objetivo preliminar antes del acabado</strong> · '+labText(effect.estimate)+
    (directions.length?' · prepara una prueba '+directions.join(', '):'')+'</p>':notice('El objetivo calculado queda fuera del rango admitido. Revisa el acabado y caracteriza otra condición.'))+
   notice('La compensación resta el desplazamiento medido. Confírmala con una nueva aplicación y medición del producto terminado.');
 }
 function effects(v,trial){
  return trial.before&&trial.after&&v.process.finish!==finishes[0]?finishEffect(v.target,trial.before,trial.after,v.metric):null;
 }
 function metamerism(v,trial){
  const sample=trial.finalSpectrum?.length?trial.finalSpectrum:trial.afterSpectrum?.length?trial.afterSpectrum:trial.adjustedSpectrum?.length?trial.adjustedSpectrum:trial.beforeSpectrum;
  if(!v.reflectance?.length||!sample?.length)return notice('Para evaluar metamerismo registra las curvas espectrales de ambas muestras. LAB bajo una sola luz es insuficiente.');
  const [,observer]=v.process.illuminant.split(' / ');
  const rows=lights.flatMap(light=>{
   const reference=reflectanceLab(v.reflectance,light,observer), measured=reflectanceLab(sample,light,observer);
   return reference&&measured?[[light,comparison(reference,measured,v.metric)]]:[];
  });
  return rows.length?'<h4>Comparación espectral por iluminante</h4><p>'+rows.map(([light,d])=>light+' · '+method(v)+' '+d.toFixed(2)).join(' | ')+'</p>'+
   notice('Estimación a partir de reflectancia entre 380 y 780 nm para observador '+observer+'. Confirma físicamente los resultados, especialmente con fluorescencia, blanqueadores, metalizados o brillo direccional.'):
   notice('Para estimar bajo otras luces, ambas curvas deben cubrir 380–780 nm con intervalos de hasta 20 nm.');
 }
 function labView(){
  const v=get().value, rows=history().filter(r=>sameRun(r.value));
  const latest=rows.at(-1)?.value||{}, pair=rows.findLast(r=>r.value.before&&r.value.after)?.value;
  const effect=effects(v,pair||{});
  const samples=[['Objetivo · '+(v.targetMode==='Calculado a partir de reflectancia'?'calculado':'registrado'),v.target],['Tinta actual',latest.adjusted||latest.before||pair?.before],['Tinta compensada estimada',effect?.feasible?effect.estimate:null],['Prueba acabada',latest.after||pair?.after],['Resultado final medido',completed().at(-1)?.value.final]];
  return '<h3>Comparación del producto</h3><div class="match-swatches">'+samples.map(([label,lab])=>{
   const color=lab&&displayLab(lab,v.process.illuminant);
   return '<article><strong>'+label+'</strong><div class="swatch" style="--ink:'+(color?.hex||'var(--raised)')+'"></div><small>'+labText(lab)+'</small></article>';
  }).join('')+'</div>'+notice('Las muestras sRGB son simulaciones visuales disponibles para D50/D65 de 2°. Usa los valores medidos para decidir.')+
   (effect?shiftMarkup(v,effect):'')+spectrals(latest)+
   metamerism(v,latest)+
   '<div data-match-inspector></div>';
 }
 const delta00=(a,b)=>comparison(a,b);
 function formulation(){
  const v=get().value;
  return '<h3>Formular con tu catálogo</h3>'+notice('Busca mezclas verificadas para las condiciones registradas. Para corregir una mezcla, indica su composición real y usa una lectura reciente antes del acabado.')+
   form('formula',grid(field('mode','Operación',['Nueva mezcla','Corregir mezcla existente'])+
    field('preset','Tamaño de prueba (g)',['10','50','100','250','500','1000','Personalizado'],'100')+
    '<div data-match-batch hidden>'+field('batch','Cantidad personalizada (g)','number')+'</div>'+
    '<div data-match-parts hidden>'+field('parts','Mezcla actual, código: gramos por línea','textarea')+'</div>')+
   '<div class="form-actions">'+btn('Abrir receta manual','data-match-legacy')+'</div>','Buscar con antecedentes medidos');
 }
 function formulaResult(input){
  const v=get().value,p=v.process;
  if(!p.anilox||!(Number(p.bcm)>0)||!p.geometry||!p.backing)throw new Error('Registra anilox, BCM real, geometría y fondo para buscar evidencia comparable.');
  const catalog=inks(),settings={...p,bcm:Number(p.bcm)};
  for(const [key] of processFields)if(settings[key]===''||settings[key]==null)delete settings[key];
  const available=catalog.filter(ink=>ink.value.available);
  const trials=own('caracterizaciones').concat(own('correcciones'));
  const matched=history().filter(r=>sameRun(r.value));
  const local=matched.findLast(r=>r.value.before&&r.value.after)?.value;
  const profile=matchingFinish(v,allTrials())[0];
  const pair=local||profile?.value;
  const effect=effects(v,pair||{});
  if(v.process.finish!==finishes[0]&&!effect?.feasible)
   return notice('Mide primero el par antes/después del acabado para identificar un objetivo inicial de tinta.');
  const target=effect?.estimate||v.target;
  const source=effect?notice('Objetivo preliminar de la tinta: '+labText(target)+(local?' · par de esta igualación.':' · perfil verificado: '+profile.title+'.')):'';
  if(input.mode==='Nueva mezcla'){
   const batch=positive(input.preset==='Personalizado'?input.batch:input.preset,'El tamaño de prueba');
   const proposals=formulations(trials,available,{target,conditions:settings,batch,tolerance:v.metric===0?v.tolerance:undefined},delta00);
   return source+(proposals.length?proposals.map(({record,parts,delta,count})=>candidate(record,parts,catalog,'ΔE00 observado '+delta.toFixed(2)+' · '+count+' prueba(s) · Escalado de una mezcla medida.')).join(''):
    notice('No se encontró una mezcla verificada, compatible y disponible para estas condiciones. Registra una prueba medida antes de asignar proporciones.')+historicalRecipe(v,batch,catalog));
  }
  const trial=matched.findLast(r=>r.value.adjusted||r.value.before)?.value, currentLab=trial?.adjusted||trial?.before;
  if(!currentLab)throw new Error('Registra LAB de la mezcla actual en Pruebas experimentales.');
  const parts=mixture(input.parts,catalog);
  const evidence=allTrials().filter(r=>r.value.verified&&r.value.parts?.length&&r.value.additions?.length&&r.value.before&&r.value.adjusted).map(r=>({...r,value:{
   ...r.value,mode:'ajuste',conditions:r.value.process,after:r.value.adjusted
  }}));
  const results=corrections([...trials,...evidence],catalog,{target,current:currentLab,conditions:settings,parts},delta00);
  const total=parts.reduce((sum,part)=>sum+part.grams,0);
  const interpolated=localCorrections([...trials,...evidence],catalog,{target,current:currentLab,conditions:settings,parts},delta00)
   .map(r=>candidate({title:'Interpolación entre dosis medidas'},scale(r.add,r.add[0].grams),catalog,
    'Para '+total+' g · '+r.count+' ensayos · ΔE00 estimado '+r.best.toFixed(2)+' a '+r.worst.toFixed(2)+' · confianza baja')+
    notice('La dosis está entre dos adiciones ensayadas del mismo producto. Comprueba la predicción con otra porción antes de escalar.'));
  const discrete=results.map(r=>{
   const combined=new Map(parts.map(part=>[part.id,part.grams]));
   for(const part of r.add)combined.set(part.id,(combined.get(part.id)||0)+part.grams);
   const addMass=r.add.reduce((sum,part)=>sum+part.grams,0),final=total+addMass;
   const directions=workshopPlan(differences(currentLab,r.estimated),false);
   return candidate(r.record,scale(r.add,addMass),catalog,'Adiciones para '+total+' g · ΔE00 estimado '+r.score.toFixed(2)+' · '+(r.count>1?'confianza moderada':'confianza baja'))+
    '<p>Peso después de agregar: '+final.toFixed(3)+' g. '+esc(directions.map(d=>d.title).join(' · '))+'</p>'+
    (r.risks.length?notice('El ensayo también indica riesgo de alejar '+r.risks.join(', ')+'.'):'')+
    '<h4>Composición resultante</h4>'+partsList(scale([...combined].map(([id,grams])=>({id,grams})),final),catalog)+
    '<h4>Variante desde cero para la masa inicial</h4>'+partsList(r.reduced,catalog)+notice('Formula la variante en una porción aparte. Los componentes de una tinta ya mezclada se ajustan por adición o dilución compatible.');
  });
  return source+([...discrete,...interpolated].join('')||notice('Los antecedentes comparables son insuficientes para estimar gramos. Registra la composición, adición y LAB antes y después de una prueba controlada.'));
 }
 function historicalRecipe(v,batch,catalog){
  const entry=formulas().find(r=>r.id===Number(v.process.formulaId));
  const parts=entry?.value.weighedParts;
  if(!parts?.length||parts.some(p=>!(Number.isFinite(p.grams)&&p.grams>0))||entry.value.technology!==v.process.technology)return '';
  const scaled=scale(parts,batch);
  return '<h4>Fórmula histórica · '+esc(entry.title)+'</h4>'+notice('Escalado de referencia. Confirma la identidad de las tintas, compatibilidad, disponibilidad y resultado sobre el producto acabado.')+
   '<ol>'+scaled.map((p,i)=>'<li>'+esc(parts[i].name||catalog.find(ink=>ink.id===p.id)?.title||entry.value.ingredients?.find(ink=>ink.id===p.id)?.name||'Componente sin identificar')+
   ' · '+p.grams.toFixed(3)+' g · '+p.percent.toFixed(2)+' %</li>').join('')+'</ol>';
 }
 function partsList(parts,catalog){
  return '<ol>'+parts.map(part=>{
   const item=catalog.find(ink=>ink.id===part.id);
   return '<li>'+esc(item?.title||'Tinta archivada')+' · '+esc(item?.value.code||'')+' · '+part.grams.toFixed(3)+' g · '+part.percent.toFixed(2)+' %</li>';
  }).join('')+'</ol>';
 }
 function candidate(record,parts,catalog,label){
  const cost=lotCost(parts,catalog);
  const total=parts.reduce((sum,part)=>sum+part.grams,0);
  return '<section class="lab-candidate"><h4>'+esc(record.title)+'</h4><p>'+esc(label)+'</p>'+partsList(parts,catalog)+
   (cost?'<p>Costo según lotes · '+esc(cost.currency)+' '+cost.amount.toFixed(2)+' · '+(cost.amount*1000/total).toFixed(2)+' por kg</p>':notice('Costo pendiente: faltan lotes con precio y existencia confirmados.'))+'</section>';
 }
 function diagnose(){
  const record=get(),v=record.value,p=v.process, latest=history().filter(r=>sameRun(r.value)).at(-1)?.value||{};
  const observed=latest.final||latest.after||latest.adjusted||latest.before;
  const d=observed&&differences(v.target,observed);
  const effect=effects(v,latest);
  const branches=[
   ...(effect?[['Acabado','Se dispone de un par medido','Repite el par sobre la misma película, con el mismo fondo y recubrimiento. El brillo y la dispersión superficial pueden modificar la lectura.','Compara el aporte y el curado del acabado.','Conserva una prueba testigo por lote.','Compensar tinta primero puede duplicar el desplazamiento.']]:[]),
   ['Transferencia de tinta',p.bcm?'BCM real registrado '+p.bcm:'Aporte real pendiente','Compara una impresión de la misma mezcla con un anilox verificado y mide cobertura y uniformidad.','Verifica obstrucción, desgaste, viscosidad y velocidad antes de cambiar pigmentos.','Registra BCM medido y limpieza por rodillo.','Más BCM puede alterar la cobertura, el secado o el curado.'],
   ['Sustrato, fondo e iluminación',v.patternMaterial||'Material del patrón pendiente','Imprime en el sustrato final y mide con el respaldo, blanco y envase de uso. Compara las dos muestras bajo las luces acordadas.','Aísla fondo y soporte antes de ajustar la tinta.','Usa un patrón físico aprobado en condiciones documentadas.','Una comparación entre soportes puede atribuir a la fórmula un cambio óptico.'],
   ['Estado de la tinta',p.inkState||'Estado de tinta pendiente','Compara viscosidad, copa, temperatura, pH cuando aplique y secado con la ficha y la tirada de referencia.','Corrige primero la condición de proceso comprobada según ficha técnica.','Registra temperatura, pH y viscosidad a intervalos de tirada.','Añadir pigmento o aditivo a una tinta inestable puede empeorar la transferencia.']
  ];
  return '<h3>Diagnóstico de la igualación</h3>'+
   (d?'<p>Desviaciones de la última lectura · ΔL* '+d.dl.toFixed(2)+' · Δa* '+d.da.toFixed(2)+' · Δb* '+d.db.toFixed(2)+' · ΔC* '+d.dc.toFixed(2)+'</p>':notice('Registra una lectura para identificar la desviación.'))+
   assessReference(v).map(notice).join('')+
   branches.map(([title,evidence,check,action,prevention,risk])=>'<details class="lab-detail"><summary>'+esc(title)+'</summary><dl>'+
    [['Evidencia',evidence],['Prueba',check],['Acción si se confirma',action],['Prevención',prevention],['Riesgo',risk]].map(([key,text])=>'<dt><strong>'+key+'</strong></dt><dd>'+esc(text)+'</dd>').join('')+'</dl></details>').join('')+
   (d?'<h4>Prueba de ajuste</h4><ul>'+workshopPlan(d,score(v,observed)<=v.tolerance).map(step=>'<li><strong>'+esc(step.title)+'</strong> '+esc(step.action)+' '+esc(step.check)+'</li>').join('')+'</ul>':'')+
   '<p>Consulta referencias para acordar condiciones de medición, observación y proceso.</p><ul><li><a href="https://www.iso.org/search.html?q=ISO%2013655">ISO 13655</a></li><li><a href="https://www.iso.org/search.html?q=ISO%203664">ISO 3664</a></li><li><a href="https://www.iso.org/search.html?q=ISO%2012647-6">ISO 12647-6</a></li><li><a href="https://www.flexography.org/first/">FIRST · FTA</a></li></ul>';
 }
 const designs=[
  ['Acabado','Par sin y con acabado. Si cambia el color, prepara también un testigo del acabado sobre blanco y gris.'],
  ['Anilox','Ensaya dos anilox con la misma mezcla y el mismo soporte. Mide BCM real, cobertura, uniformidad y color.'],
  ['Concentración','Conserva un control. Pesa porciones iguales y registra una sola adición por porción.'],
  ['Sustrato','Imprime la misma tinta con el mismo aporte sobre ambos soportes. Compara con respaldo controlado.'],
  ['Lote de acabado','Mantén aporte, sustrato y curado. Aplica cada lote sobre porciones de la misma impresión.']
 ];
 function experiments(){
  return '<h3>Pruebas experimentales</h3>'+notice('Elige una variable y conserva un testigo. Guarda cada iteración por separado para comparar resultados.')+
   '<details><summary>Diseños de prueba</summary><dl>'+designs.map(([key,text])=>'<dt><strong>'+key+'</strong></dt><dd>'+text+'</dd>').join('')+'</dl></details>'+
   form('trial',grid(field('trialTitle','Nombre de la prueba','text','',true)+field('variable','Variable que se modifica',designs.map(([key])=>key))+
   field('notes','Observaciones, cambios de proceso y lote','textarea'))+
   '<details><summary>Variante de anilox y aporte</summary>'+grid(field('trialAnilox','Anilox alternativo')+field('trialBcm','BCM real de la variante','number'))+'</details>'+
   triplet('antes','LAB inicial de tinta')+triplet('ajuste','LAB tras ajuste de tinta')+
   triplet('acabado','LAB con acabado en el par de prueba')+triplet('final','LAB del producto terminado')+
   '<details><summary>Composición, adición y reflectancia</summary>'+grid(field('parts','Composición inicial, código: gramos','textarea')+
   field('additions','Adición real, código: gramos','textarea')+['antes','ajuste','acabado','final'].map(key=>
    field(key+'Spectrum','Reflectancia · '+key+' (nm, % por línea)','textarea')).join(''))+'</details>'+
   field('verified','Verifiqué la prueba y la medición en las condiciones registradas','checkbox'),'Registrar medición');
 }
 function journal(){
  const v=get().value, rows=history(), points=completed().map(r=>score(v,r.value.final)), max=Math.max(1,v.tolerance,...points);
  const x=i=>34+i*424/Math.max(1,points.length-1), y=n=>120-n*96/max;
  const graph=points.length?'<figure class="lab-spectrum"><svg viewBox="0 0 480 147" role="img" aria-label="Evolución Delta E del producto terminado">'+
   '<path d="M34 16V120H458" fill="none" stroke="currentColor"/><path d="M34 '+y(v.tolerance)+'H458" stroke="var(--pink)" stroke-dasharray="4 3"/>'+
   '<polyline fill="none" stroke="var(--cyan)" stroke-width="2" points="'+points.map((n,i)=>x(i)+','+y(n)).join(' ')+'"/>'+
   points.map((n,i)=>'<circle cx="'+x(i)+'" cy="'+y(n)+'" r="4" fill="var(--cyan)"><title>'+n.toFixed(2)+'</title></circle>').join('')+
   '<text x="35" y="140">Iteraciones del producto terminado · '+method(v)+'</text></svg></figure>':'';
  return graph+(rows.length?'<div class="table-scroll"><table class="table"><thead><tr><th>Prueba</th><th>Antes</th><th>Ajuste</th><th>Acabado</th><th>Final</th><th>'+method(v)+'</th><th>Observaciones</th></tr></thead><tbody>'+
   rows.map(({title,value:t})=>'<tr><td>'+esc(title)+'</td>'+['before','adjusted','after','final'].map(key=>'<td>'+measuredLabel(t,key)+'</td>').join('')+
   '<td>'+(t.final&&(sameRun(t)||t.variant&&JSON.stringify(t.target)===JSON.stringify(v.target))?score(v,t.final).toFixed(2):'—')+'</td><td>'+esc([t.variant?'Anilox '+t.variant.anilox+' · '+t.variant.bcm+' BCM':'',t.notes,sameRun(t)?'':'Variante o condiciones históricas distintas'].filter(Boolean).join(' · '))+'</td></tr>').join('')+
   '</tbody></table></div>':notice('Todavía no hay pruebas registradas.'));
 }
 function reportRows(){
  const record=get(),v=record.value,t=completed().at(-1), chosen=formulas().find(r=>r.value.matchTrialId===t?.id&&t)||formulas().find(r=>r.id===Number(v.process.formulaId));
  const lab=t?.value.final,d=lab&&differences(v.target,lab);
  const status=!lab?'Información insuficiente':score(v,lab)>v.tolerance?'Requiere corrección':
   assessReference(v).length>0&&v.origin!=='Patrón físico autorizado'?'Dentro de tolerancia · revisar autorización del cliente':'Dentro de tolerancia';
  return [
   ['Igualación',record.title],['Cliente',v.customer],['Producto',v.product],['Origen',v.origin],['Patrón LAB',labText(v.target)],['Tipo de dato del patrón',v.targetMode||'Medido'],['Material del patrón',v.patternMaterial],
   ['Producto terminado LAB',labText(lab)],['Producto terminado LCh',lab?labText([lab[0],d.c2,d.h2]):'—'],
   ['Método',method(v)],['Tolerancia',v.tolerance],['Resultado',lab?score(v,lab).toFixed(3):'—'],['Evaluación',status],
   ['Fórmula',chosen?.title||'Pendiente'],['Estado de fórmula',chosen?.status||'Pendiente'],['Componentes',chosen?.value.components||'Pendiente'],['Costo',chosen?.value.estimatedCost?.amount??'Pendiente'],
   ['Observaciones de la última prueba',t?.value.notes],['Responsable',v.responsible],...Object.entries(v.process).filter(([,value])=>String(value??'').trim()).map(([key,value])=>[
    [...processSpecs,...substrateSpecs,...finishSpecs].find(row=>row[0]===key)?.[1]||({
     substrate:'Sustrato',technology:'Tecnología',illuminant:'Iluminante y observador',condition:'Condición del instrumento',
     finish:'Acabado',family:'Familia cromática',formulaId:'Referencia de fórmula'
    })[key]||key,value])
  ];
 }
 function finalParts(trial){
  const values=trial?.value, parts=values?.parts||[];
  if(!parts.length)return [];
  const combined=new Map(parts.map(part=>[part.id,part.grams]));
  for(const part of values.additions||[])combined.set(part.id,(combined.get(part.id)||0)+part.grams);
  return [...combined].map(([id,grams])=>({id,grams}));
 }
 function reports(){
  const v=get().value,trial=completed().at(-1),t=trial?.value;
  const published=formulas().find(r=>r.value.matchTrialId===trial?.id&&trial);
  const eligible=t?.verified&&score(v,t.final)<=v.tolerance;
  return '<h3>Reporte de igualación</h3><dl class="match-report">'+reportRows().map(([label,value])=>'<dt>'+esc(label)+'</dt><dd>'+esc(value||'—')+'</dd>').join('')+
   '</dl><div class="form-actions">'+btn('Exportar Excel','data-match-excel')+btn('Imprimir / guardar PDF','data-match-print')+
   (eligible&&finalParts(trial).length&&!published&&canEdit()?btn('Enviar fórmula medida a revisión','data-match-final'):'')+
   (published||eligible&&v.process.formulaId?btn('Abrir fórmula para revisión','data-match-review'):'')+'</div>'+
   notice('La aprobación de la fórmula y el visto bueno del cliente se registran mediante el flujo de Fórmulas guardadas.');
 }
 function wrapper(legacy){
  return '<section id="matching-workbench" class="panel match-workbench">'+
   '<div class="form-grid">'+options('matchProject','Igualación guardada',records(),current)+
   '<div class="form-actions">'+btn('Nueva igualación','data-match-new')+btn('Receta manual','data-match-legacy')+btn('Consultar diagnóstico','data-match-tab="4"')+'</div></div>'+
   '<div class="match-tabs" role="group" aria-label="Etapas de igualación"></div><div class="match-content"></div>'+
   '<div data-match-legacy-panel hidden>'+legacy+'</div></section>';
 }
 function repaint(){
  const host=work();
  if(!host)return;
  host.querySelector('.match-tabs').innerHTML=tabs.map((label,i)=>'<button type="button" class="secondary" data-match-tab="'+i+'" aria-pressed="'+(tab===i)+'">'+esc(label)+'</button>').join('');
  const dest=host.querySelector('.match-content'), record=get();
  const stages=[setup,formulation,finish,labView,diagnose,experiments,()=>btn('Abrir catálogo actual','data-view="tintas"'),characterization,journal,reports];
  dest.innerHTML=tab===0||tab===6||record?stages[tab]():notice('Crea o selecciona una igualación para usar esta herramienta.');
  host.querySelector('[name=matchProject]').value=record?String(record.id):'';
  if(tab===3&&record){
   const v=record.value,latest=history().filter(r=>sameRun(r.value)).at(-1)?.value||{};
   const sample=latest.final||latest.after||latest.adjusted||latest.before;
   if(sample)dest.querySelector('[data-match-inspector]').append(comparisonInspector(v.target,sample,differences(v.target,sample),
    score(v,sample)<=v.tolerance,[displayLab(v.target,v.process.illuminant),displayLab(sample,v.process.illuminant)]));
  }
 }
 async function persist(record){
  const reply=await api('records',record);await refresh();return reply.id;
 }
 async function submit(formNode){
  if(!canEdit()&&formNode.dataset.matchForm!=='formula')throw new Error('Tu rol solo permite consultar estas igualaciones.');
  const v=Object.fromEntries(new FormData(formNode));
  if(formNode.dataset.matchForm==='formula'){
   const dest=formNode.querySelector('.result');dest.innerHTML=formulaResult(v);dest.hidden=false;return;
  }
  if(formNode.dataset.matchForm==='project'){
   const photo=formNode.elements.photo.files[0];
   if(photo&&(photo.size>1000000||!/image\/(png|jpeg|webp)/.test(photo.type)))throw new Error('Usa una foto PNG, JPEG o WebP de hasta 1 MB.');
   const keys=[...processSpecs,...substrateSpecs,...finishSpecs].map(([key])=>key);
   const process=Object.fromEntries(keys.map(key=>[key,String(v[key]||'').trim()]));
   for(const [key,label,type] of [...processSpecs,...substrateSpecs,...finishSpecs]){
    if(type!=='number'||!process[key])continue;
    const n=Number(process[key]);
    if(!Number.isFinite(n)||n<0&&!['temperature'].includes(key)||['opacity','transfer'].includes(key)&&n>100||key==='ph'&&n>14)
     throw new Error('Revisa el valor de '+label+'.');
   }
   if(v.finish===finishes[0])for(const [key] of finishSpecs)delete process[key];
   Object.assign(process,{technology:v.technology,substrate:v.substrate,finish:v.finish,condition:v.condition,illuminant:v.light+' / '+v.observer,
    formulaId:Number(v.formulaId)||null,family:v.family.trim()});
   if(v.substrate==='Personalizado'&&!process.materialCode)throw new Error('Identifica el material personalizado.');
   const reflectance=spectrum(v.reflectance), entered=read(v,'objetivo',v.targetFormat);
   const target=entered||reflectanceLab(reflectance,v.light,v.observer);
   if(!target)throw new Error('Ingresa las coordenadas objetivo o una curva válida de 380–780 nm. La fotografía se guarda como evidencia visual.');
   const value={target,targetMode:entered?'Medido / registrado':'Calculado a partir de reflectancia',substrateLab:read(v,'sustrato'),origin:v.origin,patternMaterial:v.patternMaterial,
    metric:metrics.indexOf(v.metric),tolerance:positive(v.tolerance,'La tolerancia'),customer:v.customer,product:v.product,
    reflectance,process,responsible:state.user.name};
   current=await persist({id:get()?.id,kind:'igualacion',title:v.title,status:'Registrada',value});
   if(photo){
    try{await api('match-photo',{id:current,filename:photo.name,data:await encodeFile(photo)});await refresh();}
    catch(error){repaint();throw new Error('Igualación guardada. Fotografía pendiente: '+error.message);}
   }
   updateSelector();
   repaint();toast('Igualación guardada');return;
  }
  const trial=formNode.dataset.matchForm==='trial', catalog=inks(), project=get().value;
  const value={matchId:current,verified:v.verified==='on',before:read(v,'antes','CIELAB',!trial),after:read(v,'acabado','CIELAB',!trial),
   adjusted:read(v,'ajuste'),final:read(v,'final'),notes:v.notes||'',variable:v.variable||'Acabado',
   beforeSpectrum:spectrum(v.antesSpectrum),afterSpectrum:spectrum(v.acabadoSpectrum),adjustedSpectrum:spectrum(v.ajusteSpectrum),finalSpectrum:spectrum(v.finalSpectrum),
   parts:v.parts?.trim()?mixture(v.parts,catalog):[],additions:v.additions?.trim()?mixture(v.additions,catalog):[]};
  if(trial&&(v.trialAnilox?.trim()||v.trialBcm)){
   if(!v.trialAnilox?.trim())throw new Error('Escribe el código del anilox de la variante.');
   value.variant={anilox:v.trialAnilox.trim(),bcm:positive(v.trialBcm,'El BCM real de la variante')};
  }
  if(value.after&&!value.before)throw new Error('Registra LAB inicial para el par de acabado.');
  if(value.additions.length&&(!value.before||!value.adjusted||!value.parts.length))throw new Error('Para registrar una adición, indica la composición inicial y mide LAB antes y después.');
  if([...value.parts,...value.additions].some(part=>catalog.find(ink=>ink.id===part.id)?.value.technology!==project.process.technology))
   throw new Error('La tecnología de cada componente debe coincidir con la igualación.');
  await persist({kind:'igualacion-prueba',title:v.trialTitle?.trim()||'Par antes y después',status:'Registrada',value});
  if(trial)tab=8;
  repaint();
  if(!trial){
   const result=work().querySelector('.match-content .result');
   result.innerHTML=shiftMarkup(project,effects(project,value));result.hidden=false;
  }
  toast('Prueba guardada');
 }
 function updateSelector(){
  const select=work().querySelector('[name=matchProject]');
  select.parentElement.outerHTML=options('matchProject','Igualación guardada',records(),current);
 }
 function change(el){
  if(!el.closest('#matching-workbench'))return;
  if(el.name==='matchProject'){current=Number(el.value);tab=0;repaint();return;}
  if(el.form?.dataset.matchForm==='formula'&&['mode','preset'].includes(el.name)){
   const form=el.form,newMix=form.elements.mode.value==='Nueva mezcla';
   form.querySelector('[data-match-parts]').hidden=newMix;
   form.querySelector('[data-match-batch]').hidden=!newMix||form.elements.preset.value!=='Personalizado';
   form.elements.preset.disabled=!newMix;
   return;
  }
  if(el.form?.dataset.matchForm!=='project')return;
  if(el.name==='finish')el.form.querySelector('[data-finish-process]').hidden=el.value===finishes[0];
  if(el.name==='targetFormat'){
   const group=el.form.elements.objetivo0.closest('fieldset');
   const newLabels=el.value==='CIELCh'?['L*','C*','h°']:['L*','a*','b*'];
   const old=[0,1,2].map(i=>el.form.elements['objetivo'+i].value);
   let values=[];
   if(old.every(item=>item!=='')){
    try{
     if(el.value==='CIELAB')values=readLab(old.join(', '),'CIELCh');
     else{
      const [l,a,b]=readLab(old.join(', '),'CIELAB');
      values=[l,Math.hypot(a,b),(Math.atan2(b,a)*180/Math.PI+360)%360];
     }
    }catch{}
   }
   group.outerHTML=triplet('objetivo','Color objetivo medido',values,newLabels);
   return;
  }
  if(!['roller','finishRoller'].includes(el.name))return;
  const r=own('anilox').find(item=>item.id===Number(el.value));
  if(!r)return;
  const names=el.name==='roller'?['anilox','lineature','nominalBcm','bcm']:['finishAnilox','finishLpi','finishBcm','finishReal'];
  [r.value.code,r.value.lineature,r.value.nominal,r.value.real].forEach((value,i)=>{el.form.elements[names[i]].value=value??'';});
 }
 async function click(el){
  const d=el.dataset;
  if(d.matchNew!==undefined){current=0;tab=0;repaint();return true;}
  if(d.matchTab!==undefined){tab=Number(d.matchTab);repaint();work().querySelector('.match-tabs [data-match-tab="'+tab+'"]').focus();return true;}
  if(d.matchLegacy!==undefined){
   const section=work().querySelector('[data-match-legacy-panel]');
   section.hidden=!section.hidden;
   if(!section.hidden)section.scrollIntoView({block:'start'});
   return true;
  }
  if(d.matchProfile){
   const record=matchingFinish(get().value,allTrials()).find(r=>r.id===Number(d.matchProfile));
   if(record){
    const v=get().value,t=record.value;
    modal('Compensación estimada · '+record.title,shiftMarkup(v,finishEffect(v.target,t.before,t.after,v.metric)),true);
   }
   return true;
  }
  if(d.matchFinal!==undefined){
   if(!canEdit())throw new Error('Tu rol solo permite consultar el historial.');
   const record=get(),v=record.value,trial=completed().at(-1);
   const parts=finalParts(trial), catalog=inks(), total=parts.reduce((sum,p)=>sum+p.grams,0);
   if(!trial?.value.verified||score(v,trial.value.final)>v.tolerance||!parts.length)
    throw new Error('Registra una prueba final verificada y dentro de tolerancia con sus componentes pesados.');
   if(formulas().some(r=>r.value.matchTrialId===trial.id))throw new Error('La fórmula de esta prueba ya se envió a revisión.');
   const ingredients=parts.map(p=>catalog.find(r=>r.id===p.id));
   if(ingredients.some(r=>!r))throw new Error('Alguna tinta del ensayo ya no está disponible en el catálogo activo.');
   const names=scale(parts,total).map((p,i)=>ingredients[i].value.code+': '+p.percent.toFixed(6));
   const estimateCost=lotCost(parts,catalog);
   await persist({kind:'formulas',title:record.title+' · producto terminado',status:'En revisión',value:{
    target:record.title,technology:v.process.technology,substrate:v.process.substrate,anilox:v.process.anilox||'',batch:String(total),
    components:names.join('\n'),ingredients:ingredients.map(r=>({id:r.id,name:r.title,code:r.value.code})),weighedParts:parts,
    recipeCode:record.title,matchTrialId:trial.id,matchId:record.id,targetLab:v.target,finalLab:trial.value.final,processConditions:v.process,
    estimatedCost:estimateCost??null,evidenceType:'Manual',notes:'Lectura final comprobada · '+method(v)+' '+score(v,trial.value.final).toFixed(2)+' · tolerancia '+v.tolerance
   }});
   repaint();toast('Fórmula enviada a revisión');return true;
  }
  if(d.matchReview!==undefined){
   const trial=completed().at(-1), saved=formulas().find(r=>r.value.matchTrialId===trial?.id&&trial);
   const id=saved?.id||get().value.process.formulaId, formula=formulas().find(r=>r.id===id);
   if(formula){
    const nav=document.querySelector('#nav [data-view=formulas]');nav?.click();
    document.querySelector('[data-edit="'+id+'"]')?.click();
   }
   return true;
  }
  if(d.matchPrint!==undefined){
   const id=current, photo=get().value.photo?'<img class="match-photo" src="/api/match-photo?id='+id+'" alt="Fotografía de referencia">':'';
   modal('Reporte de igualación','<dl class="match-report">'+reportRows().map(([label,value])=>'<dt>'+esc(label)+'</dt><dd>'+esc(value??'—')+'</dd>').join('')+'</dl>'+photo+journal(),true);
   await document.querySelector('#dialog .match-photo')?.decode().catch(()=>{});
   document.body.classList.add('print-study');
   window.addEventListener('afterprint',()=>document.body.classList.remove('print-study'),{once:true});
   window.print();return true;
  }
  if(d.matchExcel!==undefined){
   const excel=await loadExcel(), book=new excel.Workbook(), summary=book.addWorksheet('Igualación'), trials=book.addWorksheet('Pruebas'),v=get().value;
   summary.addRows(reportRows());summary.columns[0].width=30;summary.columns[1].width=62;
   trials.addRow(['Prueba','Antes LAB','Ajuste LAB','Acabado LAB','Final LAB','ΔE final','Condiciones y método comparables','Notas','Adiciones']);
   for(const {title,value:t} of history())trials.addRow([title,labText(t.before),labText(t.adjusted),labText(t.after),labText(t.final),
    t.final&&sameRun(t)?score(v,t.final):null,sameRun(t)?'Sí':'No',t.notes,t.additions?.map(p=>p.id+': '+p.grams+' g').join(', ')||'']);
   trials.columns.forEach(column=>{column.width=24;});
   if(v.photo){
    const photo=await fetch('/api/match-photo?id='+current);
    if(photo.ok){
     if(v.photoType==='image/webp')summary.addRow(['Foto','Consulta la evidencia en KCYM 4C o en el PDF.']);
     else{
      const image=book.addImage({buffer:await photo.arrayBuffer(),extension:v.photoType==='image/png'?'png':'jpeg'});
      summary.addImage(image,{tl:{col:0,row:summary.rowCount+1},ext:{width:300,height:180}});
     }
    }
   }
   download('kcym-igualacion.xlsx',await book.xlsx.writeBuffer(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
   return true;
  }
  return false;
 }
 return {wrapper,repaint,submit,click,change};
}
