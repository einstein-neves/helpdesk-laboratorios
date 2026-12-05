
const PERFIS = Object.freeze([
  'PROFESSOR',
  'GESTOR',
  'TECNICO',
  'SUPER_ADMIN'
]);
function podeConsultar(user, ticket) {
  return (
    ['SUPER_ADMIN', 'GESTOR'].includes(user.perfil) ||
    (user.perfil === 'PROFESSOR' && ticket.solicitante_id === user.id) ||
    (
      user.perfil === 'TECNICO' &&
      (
        (ticket.tecnico_id === user.id && (ticket.department_id == null || ticket.tecnico_no_departamento === true)) ||
        (ticket.status === 'ABERTO' && ticket.tecnico_id === null && ticket.tecnico_no_departamento === true)
      )
    )
  );
}
function podeAlterarStatus(user, ticket) {
  return (
    user.perfil === 'SUPER_ADMIN' ||
    (user.perfil === 'TECNICO' && ticket.tecnico_id === user.id && (ticket.department_id == null || ticket.tecnico_no_departamento === true))
  );
}
module.exports = {
  PERFIS,
  podeConsultar,
  podeAlterarStatus
};
