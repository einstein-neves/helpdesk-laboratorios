(function () {
 // Centraliza as chamadas HTTP para que as telas compartilhem autenticação e contrato.
 const api = (path, options) => HelpDeskAuth.request(path, options);
 const service = {
  CONFIGURACAO: Object.freeze({usarApi:true,baseApi:'/api'}), tecnicoAtual:null,
  async iniciar(){service.tecnicoAtual=await HelpDeskAuth.requireUser();return service.tecnicoAtual;},
  async listarChamados() {
    try {
        const todos = [];

        for (let offset = 0; ; offset += 50) {
            const lote = await api('/tickets?offset=' + offset);
            todos.push(...lote);

            if (lote.length < 50) {
                await window.HelpDeskOfflineStore.guardarChamados(
                    service.tecnicoAtual.id,
                    todos
                );
                return todos;
            }
        }
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;

        if (!falhaDeRede || !service.tecnicoAtual) {
            throw erro;
        }

        return window.HelpDeskOfflineStore.listarChamados(
            service.tecnicoAtual.id
        );
    }
},
  buscarChamado:id=>api('/tickets/'+id),
  criarChamado:body=>api('/tickets',{method:'POST',body:JSON.stringify(body)}),
  atribuirChamado:(id,tecnicoId)=>api('/tickets/'+id+'/assign',{method:'PATCH',body:JSON.stringify({tecnicoId})}),
  classificarChamado:(id,departmentId)=>api('/tickets/'+id+'/department',{method:'PATCH',body:JSON.stringify({departmentId})}),
  atualizarStatus:(id,status,observacao)=>api('/tickets/'+id+'/status',{method:'PATCH',body:JSON.stringify({status,observacao})}),
  consultarHistorico:id=>api('/tickets/'+id+'/history'),
  listarDepartamentos:()=>api('/departments'),
  listarTecnicos:departmentId=>api('/users/technicians?departmentId='+encodeURIComponent(departmentId))
 };
 window.ChamadosService=service;
})();
