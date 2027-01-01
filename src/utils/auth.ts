import { DbUser, getUsers, setUsers } from './database';
import { addLog } from './logger';

export interface PublicUser {
  id: number;
  username: string;
  role: 'admin' | 'user';
  isDefaultPassword: boolean;
  createdAt: string;
}

const MIN_PASSWORD_LENGTH = 4;

const toPublicUser = (u: DbUser): PublicUser => ({
  id: u.id,
  username: u.username,
  role: u.role,
  isDefaultPassword: u.isDefaultPassword,
  createdAt: u.createdAt,
});

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

export const generateSalt = (): string => {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
};

export const hashPassword = async (password: string, salt: string): Promise<string> => {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
};

export const ensureDefaultAdmin = async (): Promise<void> => {
  const users = getUsers();
  if (users.length > 0) return;

  const salt = generateSalt();
  const hash = await hashPassword('admin', salt);
  const admin: DbUser = {
    id: 1,
    username: 'admin',
    role: 'admin',
    passwordHash: hash,
    passwordSalt: salt,
    isDefaultPassword: true,
    createdAt: new Date().toLocaleDateString('pt-BR'),
  };
  setUsers([admin]);
};

export const listPublicUsers = (): PublicUser[] => getUsers().map(toPublicUser);

export const hasAdminDefaultPassword = (): boolean => {
  const admin = getUsers().find(u => u.username.toLowerCase() === 'admin');
  return admin ? admin.isDefaultPassword : true;
};

export const verifyCredentials = async (username: string, password: string): Promise<PublicUser | null> => {
  const cleanUser = username.trim().toLowerCase();
  const user = getUsers().find(u => u.username.toLowerCase() === cleanUser);
  if (!user) return null;

  const candidateHash = await hashPassword(password, user.passwordSalt);
  return candidateHash === user.passwordHash ? toPublicUser(user) : null;
};

export const createUser = async (params: {
  username: string;
  password: string;
  role: 'admin' | 'user';
}): Promise<PublicUser> => {
  const cleanUsername = params.username.trim();
  if (!cleanUsername) throw new Error('Informe um nome de usuário.');
  if (params.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }

  const users = getUsers();
  if (users.some(u => u.username.toLowerCase() === cleanUsername.toLowerCase())) {
    throw new Error('Já existe um usuário com este nome.');
  }

  const salt = generateSalt();
  const hash = await hashPassword(params.password, salt);
  const newUser: DbUser = {
    id: Date.now(),
    username: cleanUsername,
    role: params.role,
    passwordHash: hash,
    passwordSalt: salt,
    isDefaultPassword: false,
    createdAt: new Date().toLocaleDateString('pt-BR'),
  };

  setUsers([...users, newUser]);
  addLog('settings', `Usuário "${cleanUsername}" (${params.role === 'admin' ? 'Admin' : 'Usuário'}) criado.`);
  return toPublicUser(newUser);
};

export const deleteUser = (targetUserId: number, currentUserId: number): void => {
  const users = getUsers();
  const target = users.find(u => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');
  if (target.username.toLowerCase() === 'admin') {
    throw new Error('O usuário "admin" não pode ser removido.');
  }
  if (target.id === currentUserId) {
    throw new Error('Você não pode remover o usuário atualmente logado.');
  }

  setUsers(users.filter(u => u.id !== targetUserId));
  addLog('settings', `Usuário "${target.username}" removido do sistema.`);
};

export const changeUserPassword = async (
  targetUserId: number,
  currentUser: PublicUser,
  params: { currentPassword?: string; newPassword: string }
): Promise<void> => {
  if (params.newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`A nova senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }

  const users = getUsers();
  const target = users.find(u => u.id === targetUserId);
  if (!target) throw new Error('Usuário não encontrado.');

  if (target.id === currentUser.id) {
    const currentHash = await hashPassword(params.currentPassword || '', target.passwordSalt);
    if (currentHash !== target.passwordHash) {
      throw new Error('Senha atual incorreta.');
    }
  }

  const newSalt = generateSalt();
  const newHash = await hashPassword(params.newPassword, newSalt);
  const updated = users.map(u =>
    u.id === targetUserId
      ? { ...u, passwordHash: newHash, passwordSalt: newSalt, isDefaultPassword: false }
      : u
  );

  setUsers(updated);
  addLog('settings', `Senha alterada para o usuário "${target.username}".`);
};
