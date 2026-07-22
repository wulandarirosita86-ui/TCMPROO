
import React, { useState } from 'react';
import { Lock, User, LogIn, Database, Mail, UserPlus, Eye, EyeOff, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { login, register } from '../services/authService';
import { UserAccount } from '../types';
import { DEFAULT_ADMIN } from '../services/db';

interface Props {
  onLoginSuccess: (user: UserAccount) => void;
}

const LoginScreen: React.FC<Props> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (activeTab === 'register') {
      if (!fullName.trim()) {
        setError('Nama lengkap atau nama klinik wajib diisi.');
        return;
      }
      if (!email.trim()) {
        setError('Email/Username wajib diisi.');
        return;
      }
      if (password.length < 6) {
        setError('Password minimal harus 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok dengan password.');
        return;
      }
    } else {
      if (!email.trim() || !password.trim()) {
        setError('Email dan password wajib diisi.');
        return;
      }
    }

    setIsLoading(true);

    try {
      if (activeTab === 'login') {
        const user = await login(email, password);
        if (user) {
          onLoginSuccess(user);
        } else {
          setError('Email atau password tidak valid. Periksa kembali data Anda.');
        }
      } else {
        const result = await register(email, password, fullName);
        if (result.success) {
          setSuccess(result.message || 'Registrasi berhasil! Silakan login dengan akun baru Anda.');
          setActiveTab('login');
          setPassword('');
          setConfirmPassword('');
        } else {
          setError(result.message || 'Registrasi gagal. Silakan coba lagi.');
        }
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem saat memproses autentikasi.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickAccess = () => {
    onLoginSuccess(DEFAULT_ADMIN);
  };

  return (
    <div className="min-h-screen bg-[#060813] flex items-center justify-center p-4 selection:bg-indigo-500 selection:text-white">
      <div className="w-full max-w-md space-y-6">
        
        {/* Brand Header */}
        <div className="text-center">
          <div className="w-20 h-20 bg-indigo-950/60 border border-indigo-500/30 rounded-3xl flex items-center justify-center mx-auto mb-5 shadow-2xl shadow-indigo-900/30">
             <Database className="w-10 h-10 text-indigo-400" />
          </div>
          <h1 className="text-3xl font-black text-white uppercase tracking-tight mb-1">TCM WuXing Pro</h1>
          <p className="text-indigo-400 text-[10px] font-bold uppercase tracking-[0.25em]">Clinical Decision Support System</p>
        </div>

        {/* Card Wrapper */}
        <div className="bg-[#111428] border border-indigo-900/40 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          
          {/* Tabs */}
          <div className="bg-[#0a0c1a] p-1.5 rounded-2xl flex border border-indigo-950">
            <button 
              type="button"
              onClick={() => { setActiveTab('login'); setError(''); setSuccess(''); }}
              className={`flex-1 py-3 text-xs font-black uppercase tracking-widest rounded-xl transition-all duration-200 flex items-center justify-center gap-2 ${activeTab === 'login' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/40' : 'text-indigo-300/60 hover:text-white'}`}
            >
              <LogIn className="w-4 h-4" /> Login
            </button>
            <button 
              type="button"
              onClick={() => { setActiveTab('register'); setError(''); setSuccess(''); }}
              className={`flex-1 py-3 text-xs font-black uppercase tracking-widest rounded-xl transition-all duration-200 flex items-center justify-center gap-2 ${activeTab === 'register' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/40' : 'text-indigo-300/60 hover:text-white'}`}
            >
              <UserPlus className="w-4 h-4" /> Daftar
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            
            {activeTab === 'register' && (
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-wider text-indigo-300/70 ml-1">Nama Lengkap / Klinik</label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-400/60" />
                  <input 
                    type="text" 
                    value={fullName} 
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-[#0a0c1a] border border-indigo-900/60 rounded-2xl py-4 pl-12 pr-4 text-white placeholder-indigo-400/40 focus:border-indigo-500 outline-none transition-all text-sm shadow-inner"
                    placeholder="Contoh: Dr. Budi / Klinik TCM Sehat"
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-indigo-300/70 ml-1">Email / Username</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-400/60" />
                <input 
                  type="text" 
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#0a0c1a] border border-indigo-900/60 rounded-2xl py-4 pl-12 pr-4 text-white placeholder-indigo-400/40 focus:border-indigo-500 outline-none transition-all text-sm shadow-inner"
                  placeholder="admin@klinik.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-indigo-300/70 ml-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-400/60" />
                <input 
                  type={showPassword ? 'text' : 'password'} 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#0a0c1a] border border-indigo-900/60 rounded-2xl py-4 pl-12 pr-12 text-white placeholder-indigo-400/40 focus:border-indigo-500 outline-none transition-all text-sm shadow-inner"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-indigo-400/60 hover:text-indigo-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {activeTab === 'register' && (
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-wider text-indigo-300/70 ml-1">Konfirmasi Password</label>
                <div className="relative">
                  <ShieldCheck className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-400/60" />
                  <input 
                    type={showPassword ? 'text' : 'password'} 
                    value={confirmPassword} 
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-[#0a0c1a] border border-indigo-900/60 rounded-2xl py-4 pl-12 pr-4 text-white placeholder-indigo-400/40 focus:border-indigo-500 outline-none transition-all text-sm shadow-inner"
                    placeholder="Ulangi password di atas"
                    required
                  />
                </div>
              </div>
            )}

            {/* Error Message Alert */}
            {error && (
              <div className="p-3.5 bg-rose-950/50 border border-rose-500/30 rounded-2xl text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Success Message Alert */}
            {success && (
              <div className="p-3.5 bg-emerald-950/50 border border-emerald-500/30 rounded-2xl text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <button 
              type="submit" 
              disabled={isLoading}
              className="w-full bg-indigo-600 text-white font-black py-4 rounded-2xl shadow-xl shadow-indigo-950/50 hover:bg-indigo-500 active:scale-[0.98] transition-all uppercase tracking-widest text-xs flex items-center justify-center gap-2 disabled:opacity-50"
            >
               {isLoading ? (
                 <span>Processing...</span>
               ) : activeTab === 'login' ? (
                 <>
                   <LogIn className="w-4 h-4" />
                   <span>Login Masuk Klinik</span>
                 </>
               ) : (
                 <>
                   <UserPlus className="w-4 h-4" />
                   <span>Daftarkan Akun Baru</span>
                 </>
               )}
            </button>
          </form>

          {/* Quick Demo Access */}
          <div className="pt-2 border-t border-indigo-950/60 text-center space-y-3">
             <p className="text-[10px] text-indigo-400/60 font-medium">
               Gunakan akun klinik terdaftar untuk menyimpan rekam medis pasien dan resep TCM secara aman.
             </p>
             <button 
               type="button"
               onClick={handleQuickAccess}
               className="text-[11px] font-black text-indigo-400 hover:text-indigo-200 uppercase tracking-wider hover:underline transition-all"
             >
               Quick Access (Demo Mode)
             </button>
          </div>

        </div>

      </div>
    </div>
  );
};

export default LoginScreen;

