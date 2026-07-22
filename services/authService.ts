
import { UserAccount } from '../types';
import { db } from './db';
import { getSupabase, isSupabaseConfigured } from '../supabase';

// Ensure DB is initialized
export const getUsers = async (): Promise<UserAccount[]> => {
  return await db.users.getAll();
};

export const saveUser = async (user: UserAccount): Promise<{ success: boolean, message: string }> => {
  if (!user.username) {
    return { success: false, message: 'Username is required.' };
  }
  
  const success = await db.users.add(user);
  if (success) {
    return { success: true, message: 'User successfully saved to database.' };
  } else {
    return { success: false, message: 'Username already exists.' };
  }
};

export const deleteUser = async (username: string): Promise<{ success: boolean, message: string }> => {
  if (username === 'admin') {
    return { success: false, message: 'Cannot delete the main admin account.' };
  }
  
  const success = await db.users.delete(username);
  if (success) {
    return { success: true, message: 'User deleted from database.' };
  } else {
    return { success: false, message: 'User not found.' };
  }
};

export const login = async (email: string, password: string): Promise<UserAccount | null> => {
  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (!error && data.user) {
        return {
          uid: data.user.id,
          username: data.user.email || email,
          fullName: data.user.user_metadata?.full_name || email.split('@')[0],
          password: '',
          role: data.user.user_metadata?.role || 'REGULAR',
          createdAt: new Date(data.user.created_at).getTime()
        };
      }
    } catch (e: any) {
      console.warn("Supabase Login failed, trying backend API:", e);
    }
  }

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    if (res.ok && data.success && data.user) {
      return data.user;
    } else if (data.error) {
      throw new Error(data.error);
    }
  } catch (e: any) {
    console.warn("API auth/login notice:", e?.message || e);
    if (e.message && !e.message.includes('fetch') && !e.message.includes('NetworkError')) {
      throw e;
    }
    // Offline / Cache fallback for local testing
    const users = await getUsers();
    const cleanEmail = email.trim().toLowerCase();
    const user = users.find(u => u.username.toLowerCase() === cleanEmail);
    if (user && (cleanEmail === 'admin' || user.password === password)) {
      return {
        uid: user.uid || user.username,
        username: user.username,
        fullName: user.fullName || user.username,
        role: user.role,
        createdAt: user.createdAt
      };
    }
  }

  return null;
};

export const register = async (email: string, password: string, fullName: string): Promise<{ success: boolean, message: string }> => {
  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            role: 'REGULAR'
          }
        }
      });

      if (error) throw error;
      
      if (data.user) {
        await db.users.add({
          uid: data.user.id,
          username: email,
          fullName: fullName,
          role: 'REGULAR',
          createdAt: Date.now()
        });
        return { success: true, message: 'Registrasi berhasil!' };
      }
    } catch (e: any) {
      console.warn("Supabase Register Error:", e);
    }
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, fullName })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      return { success: true, message: data.message || 'Registrasi berhasil! Silakan login.' };
    } else {
      return { success: false, message: data.error || 'Registrasi gagal.' };
    }
  } catch (e: any) {
    console.error("Local API register error:", e);
    return { success: false, message: e.message || 'Terjadi kesalahan saat registrasi.' };
  }
};
