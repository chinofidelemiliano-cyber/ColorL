import {observerData,illuminantData} from './matching-cie.js';
import {differences} from './instrument.js';
import {normalize,parseLab,positive,spectrum} from './lab-model.js';

export const origins=['Guía Pantone','Impresión doméstica','Papel bond','Impresión digital','Impresión offset','Impresión flexográfica','Muestra de producción anterior','Patrón físico autorizado','Referencia digital'];
export const substrates=['BOPP blanco','BOPP transparente','BOPP metalizado','BOPP mate','Polietileno','PET','Papel bond','Papel couché','Papel térmico','Material metalizado','Personalizado'];
export const finishes=['Sin barniz','Barniz mate','Barniz brillante','Barniz semimate','Barniz UV','Barniz base agua','Barniz soft touch','Barniz de alto brillo','Barniz sectorizado','Laminado mate','Laminado brillante','Personalizado'];
export const metrics=['ΔE00','ΔE76','ΔE94'];
export const methods=[0,1,2];
export const comparison=(target,sample,index=0)=>differences(target,sample).e[methods[index]];
export const labText=lab=>lab?.map(value=>value.toFixed(3)).join(', ')||'—';

export function finishEffect(target,before,after,index=0){
 const d=differences(before,after);
 const shift=[d.dl,d.da,d.db];
 const estimate=target.map((value,i)=>value-shift[i]);
 const feasible=estimate[0]>=0&&estimate[0]<=100&&estimate.slice(1).every(value=>Math.abs(value)<=200);
 return {shift,estimate,feasible,chroma:d.dc,hue:Math.min(d.c1,d.c2)<.005?null:((d.h2-d.h1+540)%360)-180,
  before:comparison(target,before,index),after:comparison(target,after,index)};
}

const profileKeys=['finish','finishCode','finishLot','finishTechnology','finishAnilox','finishLpi','finishBcm','finishReal','finishViscosity','gloss','finishCure','finishThickness',
 'substrate','materialCode','technology','anilox','bcm','lineature','machine','speed','viscosity','ph','temperature','transfer','drying',
 'whitePlate','packageColor','backing','geometry','illuminant','condition','formulaId','family'];
const requiredProfile=['finishCode','finishLot','finishAnilox','finishReal','substrate','technology','anilox','bcm','geometry','backing','illuminant','condition','formulaId','family'];
export function matchingFinish(project,rows){
 const current=project.process;
 if(current.finish===finishes[0]||requiredProfile.some(key=>!String(current[key]??'').trim()))return [];
 return rows.filter(({value})=>value.verified&&value.before&&value.after&&value.process&&
  profileKeys.every(key=>normalize(current[key])===normalize(value.process[key]))&&
  value.target&&comparison(project.target,value.target)<=project.tolerance);
}

export function assessReference(project){
 const flags=[];
 if(!['Patrón físico autorizado','Muestra de producción anterior','Guía Pantone'].includes(project.origin))
  flags.push('Confirma el aspecto del patrón con el cliente mediante una muestra física aprobada. Una fotografía o impresión de referencia puede tener otras condiciones ópticas.');
 if(!project.patternMaterial)flags.push('Identifica el material del patrón para comprobar si coincide con el material de producción.');
 else if(normalize(project.patternMaterial)!==normalize(project.process.substrate))
  flags.push('El patrón y la producción usan materiales distintos. El fondo, la absorción, el brillo y los blanqueadores ópticos pueden cambiar el resultado o provocar metamerismo. Compara pruebas físicas bajo las luces de uso.');
 if(!project.reflectance?.length)flags.push('Con LAB de un solo iluminante no se puede determinar el metamerismo. Mide la reflectancia o compara ambos físicamente bajo otras fuentes.');
 return flags;
}

// Trapezoidal integration at 5 nm with the selected standard observer and illuminant.
export function reflectanceLab(points,light,observer){
 const spd=Object.hasOwn(illuminantData,light)?illuminantData[light]:null;
 const cmf=Object.hasOwn(observerData,observer)?observerData[observer]:null;
 if(!spd||!cmf||!points?.length||points[0][0]>380||points.at(-1)[0]<780)return null;
 const white=[0,0,0], measured=[0,0,0];
 let left=0;
 for(let i=0;i<spd.length;i++){
  const wavelength=380+5*i;
  while(left+1<points.length&&points[left+1][0]<wavelength)left++;
  const [x,y]=points[left], next=points[left+1];
  if(!next||next[0]-x>20)return null;
  const fraction=(y+(next[1]-y)*(wavelength-x)/(next[0]-x))/100;
  const weight=i===0||i===spd.length-1?.5:1;
  for(let j=0;j<3;j++){
   const basis=weight*spd[i]*cmf[i][j];
   white[j]+=basis;
   measured[j]+=basis*fraction;
  }
 }
 const f=t=>t>216/24389?Math.cbrt(t):((24389/27)*t+16)/116;
 const [x,y,z]=measured.map((value,i)=>f(value/white[i]));
 return [Math.max(0,116*y-16),500*(x-y),200*(y-z)];
}

export function validateMatchingRecord(kind,value){
 if(kind==='igualacion'){
  if(!origins.includes(value.origin)||!value.process||!substrates.includes(value.process.substrate)||!finishes.includes(value.process.finish)||
     !/^(D50|D55|D65|D75|A|F2|F11) \/ (2|10)°$/.test(value.process.illuminant)||!/^M[0-3]$/.test(value.process.condition)||
     ![0,1,2].includes(value.metric))throw new Error('Verifica origen, sustrato, acabado y condiciones de medición.');
  if(!Array.isArray(value.target))throw new Error('Registra el color objetivo.');
  parseLab(value.target);
  if(value.substrateLab)parseLab(value.substrateLab);
  positive(value.tolerance,'La tolerancia');
 }else{
  if(!Number.isSafeInteger(value.matchId)||value.matchId<1)throw new Error('Selecciona una igualación guardada.');
  if(!value.before&&!value.after&&!value.final&&!value.adjusted)throw new Error('Registra al menos una medición.');
  for(const key of ['before','after','final','adjusted'])if(value[key]){if(!Array.isArray(value[key]))throw new Error('Escribe una tripleta LAB.');parseLab(value[key]);}
 }
 for(const key of ['reflectance','beforeSpectrum','afterSpectrum','finalSpectrum','adjustedSpectrum']){
  if(value[key]!=null){
   if(!Array.isArray(value[key]))throw new Error('La reflectancia debe contener pares de longitud de onda y porcentaje.');
   const points=value[key].map(point=>{
    if(!Array.isArray(point)||point.length!==2)throw new Error('Revisa el formato de los datos de reflectancia.');
    return point.join(',');
   });
   spectrum(points.join('\n'));
  }
 }
}
