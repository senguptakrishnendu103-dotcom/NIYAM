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
