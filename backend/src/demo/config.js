const crypto = require('node:crypto');
const { fail, ok } = require('../utils/http');

const demoSessions = new Map();
const PROFESSOR_EMAIL = 'professor@localhost.test';
const TECHNICIAN_EMAIL = 'tecnico@localhost.test';
let demoUsers;
let demoTechnician;

function isDemoMode() {
 return process.env.DEMO_MODE === 'true';
}

function credentials() {
 if (!isDemoMode()) throw new Error('O modo demo local não está habilitado.');
 if (process.env.NODE_ENV !== 'development') {
  throw new Error('O modo demo só pode ser usado com NODE_ENV=development.');
 }
 const email = process.env.DEMO_EMAIL?.trim().toLowerCase();
 const password = process.env.DEMO_PASSWORD;
 if (!email || !password || password.length < 20) {
  throw new Error('Configure DEMO_EMAIL e uma DEMO_PASSWORD aleatória com pelo menos 20 caracteres.');
 }
 if ([PROFESSOR_EMAIL, TECHNICIAN_EMAIL].includes(email)) throw new Error('DEMO_EMAIL deve ser diferente dos e-mails reservados para professor e tecnico.');
 const professorPassword = process.env.DEMO_PROFESSOR_PASSWORD || password;
 if (professorPassword.length < 20) throw new Error('DEMO_PROFESSOR_PASSWORD deve ter pelo menos 20 caracteres.');
 const technicianPassword = process.env.DEMO_TECHNICIAN_PASSWORD || password;
 if (technicianPassword.length < 20) throw new Error('DEMO_TECHNICIAN_PASSWORD deve ter pelo menos 20 caracteres.');
 return { email, password, professorPassword, technicianPassword };
}

function validateConfiguration() {
 if (isDemoMode()) credentials();
}

function fingerprint(value) {
 return crypto.createHash('sha256').update(String(value)).digest();
}

function sameSecret(actual, expected) {
 return crypto.timingSafeEqual(fingerprint(actual), fingerprint(expected));
}

function getUsers() {
 if (!demoUsers) {
  const { email } = credentials();
  demoUsers = [{
   id: 1,
   auth_user_id: 'local-demo-user',
   nome: 'Desenvolvedor',
   email,
   perfil: 'SUPER_ADMIN',
   ativo: true
  }, {
   id: 3,
   auth_user_id: 'local-demo-professor',
   nome: 'Professor de demonstração',
   email: PROFESSOR_EMAIL,
   perfil: 'PROFESSOR',
   ativo: true
  }];
 }
 return demoUsers;
}

function getTechnician() {
 if (!demoTechnician) {
  credentials();
  demoTechnician = {
   id: 2,
   nome: 'Técnico de demonstração',
   email: TECHNICIAN_EMAIL,
   perfil: 'TECNICO',
   ativo: true
  };
 }
 return demoTechnician;
}

function getUser(perfil = 'SUPER_ADMIN') {
 return getUsers().find(user => user.perfil === perfil);
}

function getPublicConfig() {
 const { email } = credentials();
 return { mode: 'demo', demoEmail: email };
}

function login(req, res) {
 const { email, password, professorPassword, technicianPassword } = credentials();
 const submittedEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
 const submittedPassword = typeof req.body?.senha === 'string' ? req.body.senha : '';
 const technician = getTechnician();
 const demoUser = [...getUsers(), technician].find(user => user.email === submittedEmail);
 const expectedPassword = demoUser === technician
  ? technicianPassword
  : demoUser?.perfil === 'PROFESSOR' ? professorPassword : password;
 if (!demoUser?.ativo || !sameSecret(submittedPassword, expectedPassword)) {
  throw fail(401, 'E-mail ou senha inválidos.');
 }

 const sessionUser = {
  id: demoUser.auth_user_id || 'local-demo-technician',
  email: demoUser.email,
  user_metadata: { nome: demoUser.nome }
 };
 const token = crypto.randomBytes(32).toString('base64url');
 demoSessions.set(token, demoUser);
 const session = {
  access_token: token,
  refresh_token: token,
  token_type: 'bearer',
  expires_in: 86400,
  user: sessionUser
 };
 return ok(res, { user: sessionUser, session });
}

function authenticate(req, res, next) {
 const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') || '');
 const user = match && demoSessions.get(match[1]);
 if (!user) throw fail(401, 'Sessão demo inválida ou expirada.');
 if (!user.ativo) throw fail(403, 'Usuario desativado.');
 req.identity = { id: user.auth_user_id, email: user.email, email_confirmed_at: 'local-demo' };
 req.user = user;
 next();
}

function printCredentials() {
 const { email, password, professorPassword, technicianPassword } = credentials();
 console.log('Modo demo local: os dados ficam em memória e serão reiniciados ao parar o servidor.');
 console.log('Acesso do desenvolvedor:');
 console.log('  E-mail: ' + email);
 console.log('  Senha: ' + password);
 console.log('Conta solicitante para teste local:');
 console.log('  E-mail: ' + PROFESSOR_EMAIL);
 console.log('  Senha: ' + (process.env.DEMO_PROFESSOR_PASSWORD ? professorPassword : '(a mesma senha demo acima)'));
 console.log('Conta da equipe técnica para teste local:');
 console.log('  E-mail: ' + TECHNICIAN_EMAIL);
 console.log('  Senha: ' + (process.env.DEMO_TECHNICIAN_PASSWORD ? technicianPassword : '(a mesma senha demo acima)'));
 console.log('  Acesso limitado a http://127.0.0.1');
}

module.exports = {
 isDemoMode,
 validateConfiguration,
 getPublicConfig,
 getUser,
 getUsers,
 getTechnician,
 login,
 authenticate,
 printCredentials
};
