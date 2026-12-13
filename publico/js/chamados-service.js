(function () {
 // Centraliza as chamadas HTTP para que as telas compartilhem autenticação e contrato.
 const api = (path, options) => HelpDeskAuth.request(path, options);
 let sincronizacaoAtual = null;

 async function enfileirar(usuarioId, operacao) {
    const item = await window.HelpDeskOfflineStore.enfileirar(usuarioId, operacao);
    await service.publicarEstadoFila();
    return item;
 }
 const service = {
  CONFIGURACAO: Object.freeze({usarApi:true,baseApi:'/api'}), tecnicoAtual:null,
  async iniciar() {
    service.tecnicoAtual = await HelpDeskAuth.requireUser();
    await service.publicarEstadoFila();

    if (navigator.onLine) {
        service.sincronizarFila().catch(() => {});
    }

    return service.tecnicoAtual;
},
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

async publicarEstadoFila(sincronizando = false, filaAtual = null) {
    if (!service.tecnicoAtual) return null;
    try {
        const fila = filaAtual || await window.HelpDeskOfflineStore.listarFila(service.tecnicoAtual.id);
        const itens = fila.map(item => ({
            id: item.id,
            tipo: item.tipo,
            estado: item.estado || 'PENDENTE',
            criadoEm: item.criadoEm,
            tentativas: item.tentativas || 0,
            titulo: item.payload?.titulo || '',
            erro: item.ultimoErro || ''
        }));
        const detalhe = {
            conectado: navigator.onLine,
            sincronizando,
            total: itens.length,
            pendentes: itens.filter(item => item.estado !== 'ERRO').length,
            falhas: itens.filter(item => item.estado === 'ERRO').length,
            itens
        };
        window.dispatchEvent(new CustomEvent('helpdesk:offline-queue', { detail: detalhe }));
        return detalhe;
    } catch (error) {
        const detalhe = { conectado: navigator.onLine, sincronizando: false, indisponivel: true, erro: error.message };
        window.dispatchEvent(new CustomEvent('helpdesk:offline-queue', { detail: detalhe }));
        return detalhe;
    }
},

async sincronizarFila() {
    if (sincronizacaoAtual) return sincronizacaoAtual;
    sincronizacaoAtual = (async () => {
    if (!service.tecnicoAtual || !navigator.onLine) {
        await service.publicarEstadoFila();
        return 0;
    }

    const usuarioId = service.tecnicoAtual.id;
    const itens = await window.HelpDeskOfflineStore.listarFila(usuarioId);
    await service.publicarEstadoFila(true, itens);
    let sincronizados = 0;
    const anexosSincronizados = [];

    for (const item of itens.filter(item => item.estado !== 'ERRO')) {
        try {
            if (item.tipo === 'CRIAR_CHAMADO') {
    const chamado = await api('/tickets', {
        method: 'POST',
        body: JSON.stringify(item.payload),
    });
    if (item.arquivo) {
        item.tipo = 'ENVIAR_ANEXO';
        item.ticketId = chamado.id;
        delete item.payload;
        delete item.clientRequestId;
        await window.HelpDeskOfflineStore.atualizarItemFila(item);
        const dados = new FormData();
        dados.append('arquivo', item.arquivo, item.arquivo.name);
        const anexo = await api('/tickets/' + chamado.id + '/attachments', {
            method: 'POST',
            body: dados,
        });
        anexosSincronizados.push(anexo);
    }
} else if (item.tipo === 'ATUALIZAR_STATUS') {
    await api('/tickets/' + item.ticketId + '/status', {
        method: 'PATCH',
        body: JSON.stringify(item.payload),
    });
} else if (item.tipo === 'CLASSIFICAR_CHAMADO') {
    await api('/tickets/' + item.ticketId + '/department', {
        method: 'PATCH',
        body: JSON.stringify(item.payload),
    });
} else if (item.tipo === 'ATRIBUIR_TECNICO') {
    await api('/tickets/' + item.ticketId + '/assign', {
        method: 'PATCH',
        body: JSON.stringify(item.payload),
    });
} else if (item.tipo === 'ENVIAR_ANEXO') {
    if (!item.ticketId) {
        throw new Error('O chamado vinculado ao anexo ainda não foi sincronizado.');
    }
    const dados = new FormData();
    dados.append('arquivo', item.arquivo, item.arquivo.name);
    const anexo = await api('/tickets/' + item.ticketId + '/attachments', {
        method: 'POST',
        body: dados,
    });
    anexosSincronizados.push(anexo);
} else {
    throw new Error('Tipo de operacao ainda nao suportado.');
}

            await window.HelpDeskOfflineStore.removerDaFila(item.id);
            sincronizados += 1;
        } catch (erro) {
            const falhaDeRede = !navigator.onLine || erro instanceof TypeError;

            item.tentativas = (item.tentativas || 0) + 1;
            item.estado = falhaDeRede ? 'PENDENTE' : 'ERRO';
            item.ultimoErro = erro.message;
            await window.HelpDeskOfflineStore.atualizarItemFila(item);

            if (falhaDeRede) {
                break;
            }
        }
    }

    if (sincronizados > 0) {
        window.dispatchEvent(new CustomEvent('helpdesk:offline-sync', {
            detail: { sincronizados, anexosSincronizados },
        }));
    }

    return sincronizados;
    })();
    try {
        return await sincronizacaoAtual;
    } finally {
        sincronizacaoAtual = null;
        await service.publicarEstadoFila();
    }
},

async tentarSincronizarFalhas() {
    if (!service.tecnicoAtual || !navigator.onLine) {
        await service.publicarEstadoFila();
        return 0;
    }
    const itens = await window.HelpDeskOfflineStore.listarFila(service.tecnicoAtual.id);
    for (const item of itens.filter(item => item.estado === 'ERRO')) {
        item.estado = 'PENDENTE';
        delete item.ultimoErro;
        await window.HelpDeskOfflineStore.atualizarItemFila(item);
    }
    await service.publicarEstadoFila();
    return service.sincronizarFila();
},

  async buscarChamado(id) {
    try {
        const chamado = await api('/tickets/' + id);

        if (service.tecnicoAtual) {
            await window.HelpDeskOfflineStore.guardarChamados(
                service.tecnicoAtual.id,
                [chamado]
            );
        }

        return chamado;
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;

        if (!falhaDeRede || !service.tecnicoAtual) {
            throw erro;
        }

        const chamados = await window.HelpDeskOfflineStore.listarChamados(
            service.tecnicoAtual.id
        );
        const chamadoSalvo = chamados.find(
            (item) => String(item.id) === String(id)
        );

        if (!chamadoSalvo) {
            throw erro;
        }

        return chamadoSalvo;
    }
},

  async criarChamado(body, arquivo) {
    const payload = {
        ...body,
        clientRequestId: body.clientRequestId || crypto.randomUUID(),
    };

    try {
        return await api('/tickets', {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;

        if (!falhaDeRede || !service.tecnicoAtual) {
            throw erro;
        }

        await enfileirar(service.tecnicoAtual.id, {
            tipo: 'CRIAR_CHAMADO',
            clientRequestId: payload.clientRequestId,
            payload,
            arquivo: arquivo || null,
        });

        return {
            id: 'offline-' + payload.clientRequestId,
            titulo: payload.titulo,
            solicitanteId: service.tecnicoAtual.id,
            status: 'PENDENTE_SINCRONIZACAO',
            pendenteOffline: true,
        };
    }
},
  async analisarAnexo(arquivo) {
    const dados = new FormData();
    dados.append('arquivo', arquivo, arquivo.name);
    return api('/ocr/preview', { method: 'POST', body: dados });
  },
  async enviarAnexo(chamado, arquivo) {
    if (chamado.pendenteOffline) {
        throw new Error('O anexo do chamado offline deve ser enviado junto com a criação.');
    }

    const dados = new FormData();
    dados.append('arquivo', arquivo, arquivo.name);
    try {
        return await api('/tickets/' + chamado.id + '/attachments', {
            method: 'POST',
            body: dados,
        });
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;
        if (!falhaDeRede || !service.tecnicoAtual) throw erro;

        await enfileirar(service.tecnicoAtual.id, {
            tipo: 'ENVIAR_ANEXO',
            ticketId: chamado.id,
            arquivo,
        });
        return { pendenteOffline: true };
    }
  },
  async atribuirChamado(id, tecnicoId) {
    const payload = { tecnicoId, clientOperationId: crypto.randomUUID() };
    try {
        return await api('/tickets/' + id + '/assign', {
            method: 'PATCH', body: JSON.stringify(payload),
        });
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;
        if (!falhaDeRede || !service.tecnicoAtual) throw erro;

        const tecnicos = await window.HelpDeskOfflineStore.listarTecnicos(
            (await service.buscarChamado(id)).departmentId
        );
        const tecnico = tecnicos.find((item) => String(item.id) === String(tecnicoId));
        if (!tecnico) throw new Error('Técnico não está salvo neste dispositivo. Conecte-se antes para carregar a lista.');

        await enfileirar(service.tecnicoAtual.id, {
            tipo: 'ATRIBUIR_TECNICO', ticketId: id, clientOperationId: payload.clientOperationId, payload,
        });
        await window.HelpDeskOfflineStore.atualizarChamado(service.tecnicoAtual.id, id, {
            tecnicoId: tecnico.id, tecnicoNome: tecnico.nome, status: 'EM_ATENDIMENTO',
            dataAtualizacao: new Date().toISOString(),
        });
        return { id, tecnicoId: tecnico.id, tecnicoNome: tecnico.nome, status: 'EM_ATENDIMENTO', pendenteOffline: true };
    }
},
  async classificarChamado(id, departmentId) {
    const payload = { departmentId, clientOperationId: crypto.randomUUID() };
    try {
        return await api('/tickets/' + id + '/department', {
            method: 'PATCH', body: JSON.stringify(payload),
        });
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;
        if (!falhaDeRede || !service.tecnicoAtual) throw erro;

        const departamentos = await window.HelpDeskOfflineStore.listarDepartamentos();
        const departamento = departamentos.find((item) => String(item.id) === String(departmentId));
        if (!departamento) throw new Error('Departamento não está salvo neste dispositivo. Conecte-se antes para carregar a lista.');
        const chamado = await service.buscarChamado(id);

        await enfileirar(service.tecnicoAtual.id, {
            tipo: 'CLASSIFICAR_CHAMADO', ticketId: id, clientOperationId: payload.clientOperationId, payload,
        });
        await window.HelpDeskOfflineStore.atualizarChamado(service.tecnicoAtual.id, id, {
            departmentId: departamento.id, departmentName: departamento.nome,
            dataAtualizacao: new Date().toISOString(),
        });
        return { ...chamado, departmentId: departamento.id, departmentName: departamento.nome, pendenteOffline: true };
    }
},
  async atualizarStatus(id, status, observacao) {
    const payload = {
        status,
        observacao,
        clientOperationId: crypto.randomUUID(),
    };

    try {
        return await api('/tickets/' + id + '/status', {
            method: 'PATCH',
            body: JSON.stringify(payload),
        });
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;

        if (!falhaDeRede || !service.tecnicoAtual) {
            throw erro;
        }

        await enfileirar(service.tecnicoAtual.id, {
            tipo: 'ATUALIZAR_STATUS',
            ticketId: id,
            clientOperationId: payload.clientOperationId,
            payload,
        });

    await window.HelpDeskOfflineStore.atualizarChamado(
    service.tecnicoAtual.id,
    id,
    {
        status,
        dataAtualizacao: new Date().toISOString(),
    }
);

        return { id, status, pendenteOffline: true };
    }
},
  consultarHistorico:id=>api('/tickets/'+id+'/history'),
async listarDepartamentos() {
    try {
        const departamentos = await api('/departments');
        await window.HelpDeskOfflineStore.guardarDepartamentos(departamentos);
        if (['GESTOR', 'SUPER_ADMIN'].includes(service.tecnicoAtual?.perfil)) {
            await Promise.allSettled(
                departamentos.map((departamento) => service.listarTecnicos(departamento.id))
            );
        }
        return departamentos;
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;

        if (!falhaDeRede) {
            throw erro;
        }

        return window.HelpDeskOfflineStore.listarDepartamentos();
    }
},
  async listarTecnicos(departmentId) {
    try {
        const tecnicos = await api('/users/technicians?departmentId=' + encodeURIComponent(departmentId));
        await window.HelpDeskOfflineStore.guardarTecnicos(departmentId, tecnicos);
        return tecnicos;
    } catch (erro) {
        const falhaDeRede = !navigator.onLine || erro instanceof TypeError;
        if (!falhaDeRede) throw erro;
        return window.HelpDeskOfflineStore.listarTecnicos(departmentId);
    }
  }
 };

window.addEventListener('online', () => {
    service.sincronizarFila().catch(() => {});
});
window.addEventListener('offline', () => {
    service.publicarEstadoFila();
});

 window.ChamadosService=service;
})();
