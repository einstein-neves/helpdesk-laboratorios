(function () {
 // Centraliza as chamadas HTTP para que as telas compartilhem autenticação e contrato.
 const api = (path, options) => HelpDeskAuth.request(path, options);
 const service = {
  CONFIGURACAO: Object.freeze({usarApi:true,baseApi:'/api'}), tecnicoAtual:null,
  async iniciar() {
    service.tecnicoAtual = await HelpDeskAuth.requireUser();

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

async sincronizarFila() {
    if (!service.tecnicoAtual || !navigator.onLine) {
        return 0;
    }

    const usuarioId = service.tecnicoAtual.id;
    const itens = await window.HelpDeskOfflineStore.listarFila(usuarioId);
    let sincronizados = 0;

    for (const item of itens) {
        try {
            if (item.tipo === 'CRIAR_CHAMADO') {
    await api('/tickets', {
        method: 'POST',
        body: JSON.stringify(item.payload),
    });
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
            detail: { sincronizados },
        }));
    }

    return sincronizados;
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

  async criarChamado(body) {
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

        await window.HelpDeskOfflineStore.enfileirar(service.tecnicoAtual.id, {
            tipo: 'CRIAR_CHAMADO',
            clientRequestId: payload.clientRequestId,
            payload,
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

        await window.HelpDeskOfflineStore.enfileirar(service.tecnicoAtual.id, {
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

        await window.HelpDeskOfflineStore.enfileirar(service.tecnicoAtual.id, {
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

        await window.HelpDeskOfflineStore.enfileirar(service.tecnicoAtual.id, {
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

 window.ChamadosService=service;
})();
