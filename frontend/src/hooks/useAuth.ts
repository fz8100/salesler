import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useLoginMutation, useSignupMutation, useLogoutMutation } from '@/store/api/authApi';
import { setCredentials, logout as logoutAction } from '@/store/slices/authSlice';
import type { ApiError } from '@/store/baseQuery';

export function useAuth() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);

  const [loginMutation, { isLoading: isLoggingIn }] = useLoginMutation();
  const [signupMutation, { isLoading: isRegistering }] = useSignupMutation();
  const [logoutMutation] = useLogoutMutation();

  const login = async (credentials: { email: string; password: string; rememberMe?: boolean }) => {
    const result = await loginMutation(credentials).unwrap();
    dispatch(
      setCredentials({
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      }),
    );
    if (result.user.isSuperAdmin) {
      router.push('/admin');
    } else if (result.user.onboardingStep < 6) {
      router.push('/onboarding');
    } else {
      router.push('/dashboard');
    }
  };

  const register = async (data: { name: string; email: string; password: string }) => {
    await signupMutation(data).unwrap();
  };

  const logout = async () => {
    try {
      await logoutMutation().unwrap();
    } catch {
      // Ignore server error — clear local state regardless
    }
    dispatch(logoutAction());
    router.replace('/login');
  };

  return { user, isAuthenticated, isLoggingIn, isRegistering, login, register, logout } as const;
}

// Re-export the ApiError type for callers that need to inspect error.code
export type { ApiError };
