import { requireSupabase } from '../lib/supabase'

export const authService = {
  async signUp(fullName: string, email: string, password: string) {
    const { data, error } = await requireSupabase().auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    })
    if (error) throw error
    return data
  },

  async signIn(email: string, password: string) {
    const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },

  async signInWithGoogle() {
    const { error } = await requireSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/login`,
      },
    })
    if (error) throw error
  },

  async sendMagicLink(email: string, options: { fullName?: string; shouldCreateUser: boolean }) {
    const { error } = await requireSupabase().auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        shouldCreateUser: options.shouldCreateUser,
        ...(options.fullName ? { data: { full_name: options.fullName } } : {}),
      },
    })
    if (error) throw error
  },

  async requestPasswordReset(email: string) {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  },

  async updatePassword(password: string) {
    const { error } = await requireSupabase().auth.updateUser({ password })
    if (error) throw error
  },

  async signOut() {
    const { error } = await requireSupabase().auth.signOut()
    if (error) throw error
  },
}
