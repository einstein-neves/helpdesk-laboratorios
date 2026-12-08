(function () {
    'use strict';

    const DB_NAME = 'helpdesk-offline';
    const DB_VERSION = 3;
    const CHAMADOS = 'chamados';
    const FILA = 'fila';
    const DEPARTAMENTOS = 'departamentos';
    const TECNICOS = 'tecnicos';

    function abrirBanco() {
        return new Promise((resolve, reject) => {
            const pedido = indexedDB.open(DB_NAME, DB_VERSION);

            pedido.onupgradeneeded = () => {
                const banco = pedido.result;

                if (!banco.objectStoreNames.contains(CHAMADOS)) {
                    const store = banco.createObjectStore(CHAMADOS, { keyPath: 'chave' });
                    store.createIndex('usuarioId', 'usuarioId', { unique: false });
                }

                if (!banco.objectStoreNames.contains(FILA)) {
                    const store = banco.createObjectStore(FILA, { keyPath: 'id' });
                    store.createIndex('usuarioId', 'usuarioId', { unique: false });
                }

                if (!banco.objectStoreNames.contains(DEPARTAMENTOS)) {
                    banco.createObjectStore(DEPARTAMENTOS, { keyPath: 'id' });
                }

                if (!banco.objectStoreNames.contains(TECNICOS)) {
                    const store = banco.createObjectStore(TECNICOS, { keyPath: 'chave' });
                    store.createIndex('departmentId', 'departmentId', { unique: false });
                }
            };

            pedido.onsuccess = () => resolve(pedido.result);
            pedido.onerror = () => reject(pedido.error);
        });
    }

    function transacionar(nomeStore, modo, acao) {
        return abrirBanco().then((banco) => new Promise((resolve, reject) => {
            const transacao = banco.transaction(nomeStore, modo);
            let resultado;

            try {
                const pedido = acao(transacao.objectStore(nomeStore));
                if (pedido) pedido.onsuccess = () => { resultado = pedido.result; };
            } catch (erro) {
                banco.close();
                reject(erro);
                return;
            }

            transacao.oncomplete = () => {
                banco.close();
                resolve(resultado);
            };
            transacao.onerror = () => {
                banco.close();
                reject(transacao.error);
            };
            transacao.onabort = () => {
                banco.close();
                reject(transacao.error);
            };
        }));
    }

    async function guardarChamados(usuarioId, chamados) {
        await transacionar(CHAMADOS, 'readwrite', (store) => {
            chamados.forEach((chamado) => {
                store.put({
                    chave: `${usuarioId}:${chamado.id}`,
                    usuarioId,
                    chamado
                });
            });
        });
    }

    async function listarChamados(usuarioId) {
        const registros = await transacionar(CHAMADOS, 'readonly', (store) =>
            store.index('usuarioId').getAll(usuarioId)
        );
        return registros.map((registro) => registro.chamado);
    }

    async function guardarDepartamentos(departamentos) {
    await transacionar(DEPARTAMENTOS, 'readwrite', (store) => {
        store.clear();
        departamentos.forEach((departamento) => store.put(departamento));
    });
}

    async function listarDepartamentos() {
    return transacionar(DEPARTAMENTOS, 'readonly', (store) => store.getAll());
}

async function guardarTecnicos(departmentId, tecnicos) {
    await transacionar(TECNICOS, 'readwrite', (store) => {
        tecnicos.forEach((tecnico) => store.put({
            chave: `${departmentId}:${tecnico.id}`,
            departmentId: String(departmentId),
            tecnico,
        }));
    });
}

async function listarTecnicos(departmentId) {
    const registros = await transacionar(TECNICOS, 'readonly', (store) =>
        store.index('departmentId').getAll(String(departmentId))
    );
    return registros.map((registro) => registro.tecnico);
}

async function atualizarChamado(usuarioId, chamadoId, alteracoes) {
    const chave = `${usuarioId}:${chamadoId}`;

    await transacionar(CHAMADOS, 'readwrite', (store) => {
        const pedido = store.get(chave);

        pedido.onsuccess = () => {
            if (!pedido.result) return;

            pedido.result.chamado = {
                ...pedido.result.chamado,
                ...alteracoes,
            };

            store.put(pedido.result);
        };
    });
}

    async function enfileirar(usuarioId, operacao) {
        const item = {
            id: crypto.randomUUID(),
            usuarioId,
            criadoEm: new Date().toISOString(),
            estado: 'PENDENTE',
            tentativas: 0,
            ...operacao
        };

        await transacionar(FILA, 'readwrite', (store) => store.put(item));
        return item;
    }

    async function listarFila(usuarioId) {
        const itens = await transacionar(FILA, 'readonly', (store) =>
            store.index('usuarioId').getAll(usuarioId)
        );
        return itens.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
    }

    async function atualizarItemFila(item) {
    await transacionar(FILA, 'readwrite', (store) => store.put(item));
    }

    async function removerDaFila(id) {
        await transacionar(FILA, 'readwrite', (store) => store.delete(id));
    }

    window.HelpDeskOfflineStore = {
    guardarChamados,
    listarChamados,
    guardarDepartamentos,
    listarDepartamentos,
    guardarTecnicos,
    listarTecnicos,
    atualizarChamado,
    enfileirar,
    listarFila,
    removerDaFila
};
})();
