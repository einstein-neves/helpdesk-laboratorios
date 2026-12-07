
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { podeConsultar, podeAlterarStatus } = require('../src/config/permissions');
const ticket = {
    solicitante_id: 1,
    tecnico_id: 2,
    status: 'EM_ATENDIMENTO',
    department_id: 7,
    tecnico_no_departamento: true
};
test('professor consulta somente chamados próprios', () => {
    assert.equal(podeConsultar({ id: 1, perfil: 'PROFESSOR' }, ticket), true);
    assert.equal(podeConsultar({ id: 3, perfil: 'PROFESSOR' }, ticket), false);
    assert.equal(podeAlterarStatus({ id: 1, perfil: 'PROFESSOR' }, ticket), false);
});
test('técnico altera somente chamado atribuído a si', () => {
    assert.equal(podeAlterarStatus({ id: 2, perfil: 'TECNICO' }, ticket), true);
    assert.equal(podeAlterarStatus({ id: 2, perfil: 'TECNICO' }, { ...ticket, department_id: null, tecnico_no_departamento: false }), true);
    assert.equal(podeAlterarStatus({ id: 3, perfil: 'TECNICO' }, ticket), false);
    assert.equal(podeConsultar({ id: 3, perfil: 'TECNICO' }, ticket), false);
    assert.equal(podeConsultar({ id: 1, perfil: 'TECNICO' }, ticket), false);
    assert.equal(podeAlterarStatus({ id: 2, perfil: 'TECNICO' }, { ...ticket, tecnico_no_departamento: false }), false);

    assert.equal(
        podeConsultar(
            { id: 3, perfil: 'TECNICO' },
            { ...ticket, status: 'ABERTO', tecnico_id: null }
        ),
        true
    );
    assert.equal(podeConsultar(
        { id: 3, perfil: 'TECNICO' },
        { ...ticket, status: 'ABERTO', tecnico_id: null, tecnico_no_departamento: false }
    ), false);
});
test('gestor consulta, mas não altera status; super admin altera', () => {
    assert.equal(podeConsultar({ id: 3, perfil: 'GESTOR' }, ticket), true);
    assert.equal(podeAlterarStatus({ id: 3, perfil: 'GESTOR' }, ticket), false);
    assert.equal(podeAlterarStatus({ id: 3, perfil: 'SUPER_ADMIN' }, ticket), true);
});
