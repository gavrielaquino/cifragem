// Testes do formato davidco.chords. Rodar na raiz do repositório: node --test tests/davidco-chords.test.js
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');

// O app é um arquivo só: os trechos testados são lidos direto do index.html.
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const between=(a,b)=>{ const i=html.indexOf(a), j=html.indexOf(b,i); assert.ok(i>=0&&j>i,'trecho não encontrado: '+a); return html.slice(i,j); };
const app=new Function([
  between('function uid()','function save()'),
  between('function defaultMeasure()','/* ── Music theory'),
  between('const SHARPS=','/* ── Chord dictionary: theory engine'),
  between('function parseSongKeyMode(','function romanNumeralFor('),
  between('function cdBarToMeasure(','/* AudioBuffer ->'),
  between("const DC_FORMAT=",'function exportDavidco()'),
  'return {songToDavidco,davidcoToSong,dcChord,cdToSections};'
].join('\n'))();

const M=(chords,extra)=>Object.assign({slots:chords.length,bar:'single',casa:null,chords:Object.fromEntries(chords.map((c,i)=>[String(i),c]).filter(([,c])=>c))},extra);
const S=(name,measures,extra)=>Object.assign({id:name,name,measures},extra);
const bars=(...sections)=>app.songToDavidco({title:'T',sections}).data.sections.map(s=>s.bars.map(b=>b.join(' ')).join('|'));
const strip=s=>s.sections.map(x=>({name:x.name,measures:x.measures}));
const file=o=>({format:'davidco.chords',version:1,...o});

const SPEC_A=file({title:'Grande é o Senhor',key:'G',bpm:72,timeSignature:'4/4',source:{app:'CifraGem',url:''},sections:[
  {name:'Intro',bars:[['G'],['D/F#'],['Em'],['C']]},{name:'Refrão',bars:[['C','G/B'],['Am7','D']]}]});
const SPEC_B=file({key:'Am',bpm:120,events:[{time:0,chord:'Am'},{time:2,chord:'F'},{time:4,chord:'C'},{time:5,chord:'G'}]});

test('exemplo A da especificação: importa e volta idêntico',()=>{
  const s=app.davidcoToSong(SPEC_A);
  assert.equal(s.key,'G maior'); assert.equal(s.bpm,72);
  assert.deepEqual(app.songToDavidco(s).data,SPEC_A);
});
test('exemplo B da especificação: tempos viram compassos',()=>{
  const s=app.davidcoToSong(SPEC_B);
  assert.equal(s.key,'A menor');
  assert.deepEqual(app.songToDavidco(s).data.sections,[{name:'Trecho 1',bars:[['Am'],['F'],['C','G']]}]);
});
test('ida e volta mantém seções, compassos, divisões e acordes',()=>{
  const song={title:'X',key:'Em',bpm:98.5,sections:[S('Verso',[M(['Em']),M(['']),M(['C','D']),M(['G','D/F#','Em','D'])]),S('Ponte',[M(['Bm7(b5)','E7'])])]};
  const back=app.davidcoToSong(app.songToDavidco(song).data);
  assert.deepEqual(strip(back),strip(song));
  assert.equal(back.bpm,98.5); assert.equal(back.key,'E menor');
});
test('lacunas viram o acorde que continua soando',()=>{
  assert.deepEqual(bars(S('A',[M(['G','']),M(['','C']),M(['']),M(['','','D','']),M(['','A','',''])])),['G|G C||C D|D A A A']);
  assert.deepEqual(bars(S('A',[M(['']),M(['','C'])])),['|C']);
});
test('ritornello: com e sem início marcado, e atravessando seções',()=>{
  assert.deepEqual(bars(S('A',[M(['C']),M(['D'],{bar:'rit-start'}),M(['E'])],{closingBar:'rit-end'})),['C|D|E|D|E']);
  assert.deepEqual(bars(S('A',[M(['C'])]),S('B',[M(['D']),M(['E'],{bar:'rit-end'})])),['C','D|D|E']);
  assert.deepEqual(bars(S('A',[M(['C'],{bar:'rit-start'})]),S('B',[M(['D'])],{closingBar:'rit-end'}),S('C',[M(['E'])])),['C','D','C','D','E']);
});
test('casas 1, 2 e 3',()=>{
  const c=(n,x,e)=>M([x],{casa:n,...e});
  assert.deepEqual(bars(S('A',[M(['C'],{bar:'rit-start'}),c('1','F'),c('2','G',{bar:'rit-end'}),M(['Am'])])),['C|F|C|G|Am']);
  assert.deepEqual(bars(S('A',[M(['C']),c('1','F'),c('2','G',{bar:'rit-end'}),c('3','D',{bar:'rit-end'}),M(['Am'])])),['C|F|C|G|C|D|Am']);
  // casa 2 também fechada com ":||" não repete de novo
  assert.deepEqual(bars(S('A',[M(['C']),c('1','F'),c('2','G',{bar:'rit-end'})],{closingBar:'rit-end'}),S('B',[M(['Am'])])),['C|F|C|G','Am']);
  // sem ritornello, sai na ordem escrita
  assert.deepEqual(bars(S('A',[M(['C']),c('1','F'),c('2','G')])),['C|F|G']);
});
test('tom transposto acompanha os acordes',()=>{
  assert.equal(app.songToDavidco({key:'F maior',_offset:-2,sections:[S('A',[M(['Eb'])])]}).data.key,'Eb');
  assert.equal('key' in app.songToDavidco({key:'sol',sections:[S('A',[M(['G'])])]}).data,false);
});
test('grafias de acorde',()=>{
  const ok={'C7/9':'C7(9)','G4':'Gsus4','A7/4':'A7sus4','C7M(9,13)':'C7M(9)(13)','F♯m7':'F#m7','Bº':'B°','CΔ':'C7M','am':'Am','D/F#':'D/F#','Bm7(b5)':'Bm7(b5)','Cmaj7':'Cmaj7','Gsus':'Gsus4','Asus4':'Asus4','Bb':'Bb','C7+':'C7+','Bø':'Bø','Caug':'Caug','Dm7/G':'Dm7/G'};
  for(const k in ok) assert.equal(app.dcChord(k),ok[k],k);
  for(const k of ['N.C.','Fulano','H7','C G']) assert.equal(app.dcChord(k),null,k);
  const r=app.songToDavidco({sections:[S('A',[M(['C','xyz'])])]});
  assert.deepEqual(r.unknown,['xyz']); assert.deepEqual(r.data.sections[0].bars,[['C']]);
});
test('cifra do Detectar acordes e do Ouvir sai com BPM e um compasso por compasso ouvido',()=>{
  const res={bpm:101.3,key:'D maior',bars:Array.from({length:10},(_,i)=>({t:i*2.4,beats:i===3?[null,null,null,null]:i===4?['A','A','G','G']:['D','D','D','D']}))};
  const d=app.songToDavidco({title:'Ouvida',key:res.key,bpm:res.bpm,sections:app.cdToSections(res,8,false)}).data;
  assert.equal(d.bpm,101.3); assert.equal(d.key,'D');
  assert.deepEqual(d.sections.map(s=>s.bars.length),[8,2]);
  assert.deepEqual(d.sections[0].bars.slice(3,5),[[],['A','G']]);
  assert.match(html,/if\(!src\.bpm\) src\.bpm=r\.bpm;/); assert.match(html,/key:r\.key,bpm:r\.bpm,sections\}/);
});
test('três acordes no compasso caem no tempo mais próximo',()=>{
  assert.deepEqual(app.davidcoToSong(file({sections:[{name:'A',bars:[['C','F','G']]}]})).sections[0].measures[0],M(['C','','F','G']));
});
test('arquivos inválidos têm mensagem própria',()=>{
  const bad=[[{},/não é uma cifra/],[null,/não é uma cifra/],[{format:'davidco.chords',version:2},/versão/],[file({timeSignature:'3/4'}),/4\/4/],[file({}),/nenhum compasso/],
    [file({sections:[{name:'Refrão'}]}),/Refrão.*lista de compassos/],[file({sections:[{name:'A',bars:[[1]]}]}),/compasso 1 da seção "A"/],
    [file({events:[{time:0,chord:'C'}]}),/BPM/],[file({bpm:100,events:[{chord:'C'}]}),/acorde 1/],[file({bpm:100,events:[{time:1e9,chord:'C'}]}),/longa demais/]];
  for(const [o,re] of bad) assert.throws(()=>app.davidcoToSong(o),re);
});
