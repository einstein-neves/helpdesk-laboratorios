const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const publicDir = path.resolve(__dirname, '../../publico');
function page(file) {
 return new JSDOM(fs.readFileSync(path.join(publicDir, file), 'utf8'), {
  url: 'http://localhost:3000/' + file, runScripts: 'outside-only'
 });
}
function script(dom, file) { dom.window.eval(fs.readFileSync(path.join(publicDir, 'js', file), 'utf8')); }
async function settle() { for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve)); }

test('home mostra administração somente para super admin', async () => {
 for (const perfil of ['PROFESSOR','SUPER_ADMIN']) {
  const dom=page('index.html');
  dom.window.HelpDeskAuth={requireUser:async()=>({nome:'Teste',perfil}),navigation:()=>{}};
  script(dom,'app.js'); await settle();
  assert.equal(dom.window.document.querySelector('#administracao').hidden,perfil!=='SUPER_ADMIN');
  assert.equal(dom.window.document.querySelector('#acoes').hidden,false);
  dom.window.close();
 }
});

test('abertura usa a API e não envia identidade ou prazo controlado pelo navegador', async () => {
 const dom=page('abertura.html'), doc=dom.window.document;
 const categorias=[...doc.querySelectorAll('#categoria option')].map(option=>option.value);
 for(const categoria of ['Manutenção predial','Elétrica','Ar-condicionado','Segurança/Infraestrutura']) assert.ok(categorias.includes(categoria));
 assert.deepEqual(
  [...doc.querySelectorAll('#prioridade option')].map(option=>option.value),
  ['P1','P2','P3','P4']
 );
 assert.match(doc.querySelector('.ajuda-sla').textContent,/P1: 4 h.*P2: 8 h.*P3: 24 h.*P4: 72 h/);
 let created;
 dom.window.HelpDeskAuth={navigation:()=>{}};
 dom.window.ChamadosService={
  iniciar:async()=>({id:1,nome:'Pessoa autenticada'}),listarChamados:async()=>[],
  listarDepartamentos:async()=>[{id:7,nome:'Departamento de teste'}],
  criarChamado:async body=>{created=body;return {id:8,prazoSla:'2026-11-12T12:00:00Z'};}
 };
 script(dom,'abertura.js');await settle();
 assert.equal(doc.querySelector('#solicitante').readOnly,true);
 assert.deepEqual([...doc.querySelectorAll('#departamento option')].map(option=>option.textContent),['Escolha o departamento...','Departamento de teste']);
 assert.match(doc.querySelector('#ajudaDepartamento').textContent,/Departamento de teste/);
 assert.equal(doc.querySelector('#laboratorio').tagName,'INPUT');
 assert.equal(doc.querySelector('#laboratorio').type,'text');
 doc.querySelector('#titulo').value='Projetor com falha';
 doc.querySelector('#descricao').value='Não apresenta imagem';
 doc.querySelector('#departamento').value='7';doc.querySelector('#laboratorio').value='Lab 1204 / Sala 302';doc.querySelector('#categoria').selectedIndex=1;
 doc.querySelector('#prioridade').value='P1';
 doc.querySelector('#formChamado').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));await settle();
 assert.equal(created.nivelSla,'P1');assert.equal(created.prioridade,'ALTA');
 assert.equal(created.departmentId,'7');
 assert.equal(created.laboratorio,'Lab 1204 / Sala 302');
 assert.equal(created.solicitanteId,undefined);assert.equal(created.prazoSla,undefined);
 assert.ok(doc.querySelector('#mensagem').textContent.includes('#8'));
 dom.window.close();
});

test('abertura analisa anexo, permite revisar dados OCR e aplica à descrição antes de enviar', async () => {
 const dom=page('abertura.html'), doc=dom.window.document;
 const user={id:1,nome:'Pessoa autenticada'};
 const arquivo=new dom.window.File(['pdf de teste'], 'laudo.pdf', {type:'application/pdf'});
 let arquivoAnalisado, arquivoEnviado, dadosEnviados;
 dom.window.HelpDeskAuth={navigation:()=>{}};
 dom.window.ChamadosService={
  iniciar:async()=>user,listarChamados:async()=>[],
  listarDepartamentos:async()=>[{id:7,nome:'Departamento de teste'}],
  analisarAnexo:async file=>{
   arquivoAnalisado=file;
   return {
    statusOcr:'CONCLUIDO',metodoOcr:'TEXTO_PDF',confiancaOcr:96.25,paginasTotais:2,paginasProcessadas:2,
    textoExtraido:'Patrimonio: 123456',
    dados:{tombamentos:['123456'],ordensServico:['OS-2026-001'],numerosSerie:['SN-9988'],resumo:'Dados encontrados.'}
   };
  },
  criarChamado:async(body,file)=>{
   dadosEnviados=body;arquivoEnviado=file;
   return {id:8,prazoSla:'2026-11-12T12:00:00Z'};
  },
  enviarAnexo:async()=>({
   statusOcr:'CONCLUIDO',metodoOcr:'TEXTO_PDF',confiancaOcr:96.25,paginasTotais:2,paginasProcessadas:2,
   textoExtraido:'Patrimonio: 123456',
   tombamentos:['123456'],ordensServico:['OS-2026-001'],numerosSerie:['SN-9988'],
   dadosExtraidos:{resumo:'Anexo recebido.'}
  })
 };
 script(dom,'abertura.js');await settle();
 const input=doc.querySelector('#arquivoAnexo');
 Object.defineProperty(input,'files',{configurable:true,value:[arquivo]});
 input.dispatchEvent(new dom.window.Event('change'));
 doc.querySelector('#analisarAnexo').click();await settle();
 assert.equal(arquivoAnalisado,arquivo);
 assert.equal(doc.querySelector('#statusOcr').textContent,'Concluído');
 assert.equal(doc.querySelector('#confiancaOcr').textContent,'96,25%');
 assert.equal(doc.querySelector('#tombamentoOcr').value,'123456');
 assert.equal(doc.querySelector('#ordemServicoOcr').value,'OS-2026-001');
 doc.querySelector('#numeroSerieOcr').value='SN-EDITADO';
 doc.querySelector('#numeroSerieOcr').dispatchEvent(new dom.window.Event('input'));
 doc.querySelector('#aplicarDadosOcr').click();
 assert.match(doc.querySelector('#descricao').value,/Número de série: SN-EDITADO/);
 doc.querySelector('#titulo').value='Projetor com falha';
 doc.querySelector('#departamento').value='7';
 doc.querySelector('#laboratorio').value='Laboratório de Química, bloco B';
 doc.querySelector('#categoria').selectedIndex=1;
 doc.querySelector('#formChamado').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));await settle();
 assert.equal(arquivoEnviado,arquivo);
 assert.equal(dadosEnviados.laboratorio,'Laboratório de Química, bloco B');
 assert.match(dadosEnviados.descricao,/Tombamento \/ patrimônio: 123456/);
 assert.match(doc.querySelector('#mensagemAnexo').textContent,/Arquivo anexado/);
 dom.window.close();
});

test('chamado criado offline preserva laboratório digitado na fila de sincronização', async () => {
 const dom=page('abertura.html');
 const operacoes=[];
 dom.window.navigator.__defineGetter__('onLine',()=>false);
 dom.window.crypto.randomUUID=()=> 'pedido-offline';
 dom.window.HelpDeskAuth={request:async()=>{throw new dom.window.TypeError('Sem conexão');}};
 dom.window.HelpDeskOfflineStore={
  enfileirar:async(_usuarioId,operacao)=>{operacoes.push(operacao);return operacao;},
  listarFila:async()=>operacoes
 };
 script(dom,'chamados-service.js');
 dom.window.ChamadosService.tecnicoAtual={id:31};

 const resultado=await dom.window.ChamadosService.criarChamado({
  titulo:'Projetor da sala 302',
  descricao:'Não apresenta imagem.',
  laboratorio:'Lab 1204 - Sala 302',
  departmentId:'2',
  categoria:'Audiovisual',
  prioridade:'MEDIA',
  nivelSla:'P3'
 });

 assert.equal(resultado.pendenteOffline,true);
 assert.equal(operacoes[0].tipo,'CRIAR_CHAMADO');
 assert.equal(operacoes[0].payload.laboratorio,'Lab 1204 - Sala 302');
 dom.window.close();
});

test('cliente autenticado envia FormData sem sobrescrever o boundary do navegador', async () => {
 const dom=page('abertura.html'), chamadas=[];
 dom.window.localStorage.setItem('helpdesk-demo-token','token-de-teste');
 dom.window.fetch=async(url,options)=>{
  chamadas.push({url,options});
  return {
   ok:true,status:200,
   json:async()=>({success:true,data:url==='/api/config'?{mode:'demo',demoEmail:'demo@example.test'}:{statusOcr:'CONCLUIDO'}})
  };
 };
 script(dom,'auth.bundle.js');
 const form=new dom.window.FormData();
 form.append('arquivo',new dom.window.Blob(['documento']),'laudo.pdf');
 const resultado=await dom.window.HelpDeskAuth.request('/ocr/preview',{method:'POST',body:form});
 const envio=chamadas.find(chamada=>chamada.url==='/api/ocr/preview');
 assert.equal(resultado.statusOcr,'CONCLUIDO');
 assert.equal(Object.keys(envio.options.headers).some(nome=>nome.toLowerCase()==='content-type'),false);
 assert.equal(envio.options.headers.Authorization,'Bearer token-de-teste');
 dom.window.close();
});

test('professor vê seus chamados e histórico sem controles de técnico', async () => {
 const dom=page('atendimentos.html'), doc=dom.window.document;
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const user={id:1,nome:'Solicitante',perfil:'PROFESSOR'};
 const ticket={id:8,titulo:'Chamado real',descricao:'Descrição',categoria:'Rede',laboratorio:'Lab',prioridade:'MEDIA',status:'ABERTO',tecnicoId:null,solicitanteId:1,dataAbertura:'2026-11-11T12:00:00Z'};
 dom.window.HelpDeskAuth={navigation:()=>{}};
 dom.window.ChamadosService={tecnicoAtual:user,iniciar:async()=>user,listarChamados:async()=>[ticket],buscarChamado:async()=>ticket,consultarHistorico:async()=>[]};
 script(dom,'atendimentos.js');await settle();
 assert.equal(doc.querySelector('[data-fila=disponiveis]').hidden,true);
 assert.ok(doc.querySelector('#listaChamados').textContent.includes('Chamado real'));
 doc.querySelector('[data-detalhes-id]').click();await settle();
 assert.equal(doc.querySelector('#modalDetalhes').open,true);
 assert.equal(doc.querySelector('#botaoAssumir').hidden,true);
 assert.equal(doc.querySelector('#controlesAtendimento').hidden,true);
 assert.equal(doc.querySelector('#controlesAtribuicao').hidden,true);
 assert.ok(doc.querySelector('#historicoChamado').textContent.includes('Nenhuma alteração'));
 dom.window.close();
});

test('login apresenta falha genérica e cadastro aguarda confirmação de e-mail', async () => {
 const dom=page('login.html'), doc=dom.window.document;
 let signup;
 dom.window.HelpDeskAuth={ready:Promise.resolve({auth:{getSession:async()=>({data:{session:null}})}}),
  authenticate:async(path,payload)=>{
   if(path==='/login') throw new Error('Não foi possível entrar. Confira e-mail, senha e confirmação do e-mail.');
   signup={path,payload};return {session:null};
  }};
 script(dom,'login.js');await settle();
 const form=doc.querySelector('#formLogin');
 form.dispatchEvent(new dom.window.Event('submit',{cancelable:true}));await settle();
 assert.ok(doc.querySelector('#mensagem').textContent.includes('Não foi possível entrar'));
 assert.equal(doc.querySelector('#mensagem').textContent.includes('informação privada'),false);
 doc.querySelector('#alternar').click();doc.querySelector('#nome').value='Nova pessoa';
 doc.querySelector('#email').value='example@example.com';doc.querySelector('#senha').value='not-a-real-password';
 form.dispatchEvent(new dom.window.Event('submit',{cancelable:true}));await settle();
 assert.equal(signup.path,'/usuarios');
 assert.equal(signup.payload.nome,'Nova pessoa');
 assert.equal(signup.payload.perfil,undefined);
 assert.ok(doc.querySelector('#mensagem').textContent.includes('Confirme o endereço'));
 dom.window.close();
});

test('login envia credenciais à rota REST e persiste os tokens antes de carregar o perfil', async () => {
 const dom=page('login.html'), doc=dom.window.document;
 let sent, session;
 dom.window.HelpDeskAuth={
  ready:Promise.resolve({auth:{
   getSession:async()=>({data:{session:null}}),
   setSession:async value=>{session=value;return {error:null};}
  }}),
  authenticate:async(path,payload)=>{
   sent={path,payload};
   return {session:{access_token:'access-token',refresh_token:'refresh-token'}};
  },
  requireUser:async()=>{throw new Error('Teste interrompe antes do redirecionamento.');}
 };
 script(dom,'login.js');await settle();
 doc.querySelector('#email').value='pessoa@example.com';
 doc.querySelector('#senha').value='senha-segura-123';
 doc.querySelector('#formLogin').dispatchEvent(new dom.window.Event('submit',{cancelable:true}));await settle();
 assert.equal(sent.path,'/login');
 assert.equal(sent.payload.email,'pessoa@example.com');
 assert.equal(sent.payload.senha,'senha-segura-123');
 assert.equal(session.access_token,'access-token');
 assert.equal(session.refresh_token,'refresh-token');
 dom.window.close();
});

test('login identifica o modo demo e mostra o e-mail local sem oferecer cadastro', async () => {
 const dom=page('login.html'), doc=dom.window.document;
 dom.window.HelpDeskAuth={
  ready:Promise.resolve({mode:'demo',demoEmail:'demo@localhost.test',auth:{getSession:async()=>({data:{session:null}})}}),
  requireUser:async()=>({id:1,nome:'Desenvolvedor',perfil:'SUPER_ADMIN'})
 };
 script(dom,'login.js');await settle();
 assert.equal(doc.querySelector('#titulo').textContent,'Acesso do desenvolvedor');
 assert.equal(doc.querySelector('#email').value,'demo@localhost.test');
 assert.equal(doc.querySelector('#email').readOnly,false);
 assert.equal(doc.querySelector('#alternar').hidden,true);
 assert.match(doc.querySelector('#ajudaAcesso').textContent,/DEMO_PASSWORD/);
 assert.match(doc.querySelector('#ajudaAcesso').textContent,/DEMO_PROFESSOR_PASSWORD/);
 const email=doc.querySelector('#email');
 email.value='';
 email.value='professor-editado@localhost.test';
 assert.equal(email.value,'professor-editado@localhost.test');
 doc.querySelector('#alternarDemo').click();
 assert.equal(email.value,'professor@localhost.test');
 assert.equal(email.readOnly,false);
 assert.match(doc.querySelector('#mensagem').textContent,/DEMO_PROFESSOR_PASSWORD/);
 email.value='';
 doc.querySelector('#alternarDemo').click();
 assert.equal(email.value,'tecnico@localhost.test');
 assert.equal(doc.querySelector('#titulo').textContent,'Acesso de técnico');
 assert.match(doc.querySelector('#mensagem').textContent,/DEMO_TECHNICIAN_PASSWORD/);
 assert.equal(email.readOnly,false);
 doc.querySelector('#alternarDemo').click();
 assert.equal(email.value,'demo@localhost.test');
 assert.equal(email.readOnly,false);
 dom.window.close();
});
