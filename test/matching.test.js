import test from 'node:test';
import assert from 'node:assert/strict';
import {assessReference,finishEffect,matchingFinish,reflectanceLab,validateMatchingRecord} from '../public/matching-model.js';

test('resta cambios de acabado y calcula diferencias antes y después',()=>{
 const result=finishEffect([82,2,8],[78,4,9],[79.5,1.5,8]);
 assert.deepEqual(result.shift,[1.5,-2.5,-1]);
 assert.deepEqual(result.estimate,[80.5,4.5,9]);
 assert.equal(result.feasible,true);
 assert.ok(result.before>result.after);
 assert.equal(finishEffect([99,0,0],[50,0,0],[47,0,0]).feasible,false);
});
test('un perfil reutilizable exige coincidencia del lote, la receta y el proceso documentado',()=>{
 const process={finish:'Barniz mate',finishCode:'V',finishLot:'1',finishAnilox:'A1',finishReal:'2',substrate:'BOPP blanco',
  technology:'UV',anilox:'T1',bcm:'5',geometry:'45/0',backing:'Blanco',illuminant:'D50 / 2°',condition:'M1',formulaId:7,family:'Rojo'};
 const project={target:[82,2,8],tolerance:2,process,origin:'Papel bond',patternMaterial:'Papel bond'};
 const row={value:{target:[82,2,8],before:[81,1,7],after:[82,2,8],verified:true,process}};
 assert.equal(matchingFinish(project,[row]).length,1);
 assert.equal(matchingFinish({...project,process:{...process,finishLot:'2'}},[row]).length,0);
 assert.ok(assessReference(project).some(x=>x.includes('materiales distintos')));
 assert.throws(()=>validateMatchingRecord('igualacion-prueba',{matchId:1}),/medición/);
});
test('la reflectancia neutra da croma cercano a cero en ambos observadores y varias luces',()=>{
 const points=Array.from({length:81},(_,i)=>[380+5*i,50]);
 for(const light of ['D50','D65','A','F2','F11'])for(const observer of ['2°','10°']){
  const [l,a,b]=reflectanceLab(points,light,observer);
  assert.ok(Math.abs(l-76.0693)<.0001);
  assert.ok(Math.abs(a)+Math.abs(b)<1e-8);
 }
 assert.equal(reflectanceLab(points.slice(1),'D50','2°'),null);
 assert.equal(reflectanceLab([[380,50],[780,50]],'D50','2°'),null);
});

import {localCorrections} from '../public/lab-model.js';
import {differences} from '../public/instrument.js';

test('el ajuste local interpola dosis verificadas sin extrapolar',()=>{
 const conditions={technology:'UV',substrate:'BOPP blanco',anilox:'X',bcm:5,illuminant:'D50 / 2°',condition:'M1'};
 const parts=[{id:1,grams:100}],current=[60,5,10];
 const inks=[1,2].map(id=>({id,value:{technology:'UV',available:true}}));
 const assay=(grams,a)=>({value:{verified:true,mode:'ajuste',conditions,parts,before:current,after:[60,a,10],additions:[{id:2,grams}]}});
 const delta=(a,b)=>differences(a,b).e[0];
 const config={target:[60,8,10],current,conditions,parts};
 assert.deepEqual(localCorrections([assay(1,7)],inks,config,delta),[]);
 const [choice]=localCorrections([assay(1,7),assay(2,9)],inks,config,delta);
 assert.equal(choice.add[0].grams,1.5);
 assert.equal(choice.worst,0);
 assert.deepEqual(localCorrections([assay(1,7),assay(2,9)],inks,{...config,conditions:{...conditions,bcm:6}},delta),[]);
});
