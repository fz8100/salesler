/**
 * Barrel file that composes the authService from partial service files.
 * Re-exports authService with the same shape as the original monolithic file.
 */
import { authServiceRegistration } from './auth.service.registration';
import { authServiceLogin } from './auth.service.login';
import { authServicePassword } from './auth.service.password';

export const authService = {
  ...authServiceRegistration,
  ...authServiceLogin,
  ...authServicePassword,
};
