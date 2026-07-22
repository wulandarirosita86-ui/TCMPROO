import React, { useState, useEffect } from 'react';
import { Calendar, Smile, Moon, Zap, HeartPulse, CheckCircle2, AlertCircle, TrendingUp, History, Trash2, Award, Sparkles, Activity, FileText, ChevronRight } from 'lucide-react';
import { DailyCheckIn, UserAccount, Language } from '../types';
import { db } from '../services/db';

interface Props {
  currentUser: UserAccount | null;
  appLanguage: Language;
}

export const DailyHealthCheckInPanel: React.FC<Props> = ({ currentUser, appLanguage }) => {
  const todayStr = new Date().toISOString().split('T')[0];

  const [date, setDate] = useState(todayStr);
  const [mood, setMood] = useState<DailyCheckIn['mood']>('good');
  const [sleepQuality, setSleepQuality] = useState<DailyCheckIn['sleepQuality']>('good');
  const [sleepHours, setSleepHours] = useState<number>(7.5);
  const [energyLevel, setEnergyLevel] = useState<number>(7);
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const [checkIns, setCheckIns] = useState<DailyCheckIn[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [activeTab, setActiveTab] = useState<'checkin' | 'trends' | 'history'>('checkin');

  const tcmSymptomOptions = [
    { id: 'headache', label: 'Pusing / Sakit Kepala', organ: 'Gain/Gan (Hati)' },
    { id: 'bloating', label: 'Perut Kembung / Begah', organ: 'Pi/Wei (Limpa/Lambung)' },
    { id: 'cold_limbs', label: 'Tangan / Kaki Dingin', organ: 'Yang Qi Lemah' },
    { id: 'dry_mouth', label: 'Mulut Kering / Haus', organ: 'Yin Xu (Cairan Lemah)' },
    { id: 'eye_fatigue', label: 'Mata Lelah / Penglihatan Kabur', organ: 'Gan Xue (Darah Hati)' },
    { id: 'lumbar_soreness', label: 'Nyeri Pinggang / Lutut Lemah', organ: 'Shen (Ginjal)' },
    { id: 'chest_tightness', label: 'Dada Sesak / Napas Pendek', organ: 'Fei/Xin (Paru/Jantung)' }
  ];

  const loadCheckIns = async () => {
    setIsLoading(true);
    try {
      const data = await db.checkins.getAll(currentUser?.username || currentUser?.uid);
      setCheckIns(data || []);
      
      // Auto fill if checkin exists for selected date
      const existingToday = (data || []).find(c => c.date === date);
      if (existingToday) {
        setMood(existingToday.mood);
        setSleepQuality(existingToday.sleepQuality);
        setSleepHours(existingToday.sleepHours || 7.5);
        setEnergyLevel(existingToday.energyLevel || 7);
        setSelectedSymptoms(existingToday.tcmSymptoms || []);
        setNotes(existingToday.notes || '');
      }
    } catch (e) {
      console.error('Failed to load checkins:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCheckIns();
  }, [currentUser, date]);

  const toggleSymptom = (id: string) => {
    setSelectedSymptoms(prev => 
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveSuccess('');

    const newEntry: DailyCheckIn = {
      id: `${currentUser?.username || 'user'}_${date}`,
      userUid: currentUser?.username || currentUser?.uid || 'guest',
      date,
      mood,
      sleepQuality,
      sleepHours,
      energyLevel,
      tcmSymptoms: selectedSymptoms,
      notes,
      timestamp: Date.now()
    };

    try {
      await db.checkins.add(newEntry);
      setSaveSuccess('Jurnal kesehatan harian berhasil disimpan!');
      await loadCheckIns();
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch (err) {
      console.error('Error saving check-in:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Hapus jurnal kesehatan harian ini?')) return;
    try {
      await db.checkins.delete(id);
      await loadCheckIns();
    } catch (err) {
      console.error('Error deleting check-in:', err);
    }
  };

  // Metrics
  const totalLogs = checkIns.length;
  const avgEnergy = totalLogs > 0 ? (checkIns.reduce((acc, c) => acc + (c.energyLevel || 5), 0) / totalLogs).toFixed(1) : '7.0';
  const avgSleep = totalLogs > 0 ? (checkIns.reduce((acc, c) => acc + (c.sleepHours || 7), 0) / totalLogs).toFixed(1) : '7.5';

  // Calculate Streak
  const calculateStreak = () => {
    if (checkIns.length === 0) return 0;
    const sortedDates = [...new Set(checkIns.map(c => c.date))].sort().reverse();
    let streak = 0;
    let curr = new Date();
    
    for (let i = 0; i < sortedDates.length; i++) {
      const dateStr = curr.toISOString().split('T')[0];
      if (sortedDates.includes(dateStr)) {
        streak++;
        curr.setDate(curr.getDate() - 1);
      } else if (i === 0) {
        // If today is not logged yet, check if yesterday was logged
        curr.setDate(curr.getDate() - 1);
        const yesterdayStr = curr.toISOString().split('T')[0];
        if (sortedDates.includes(yesterdayStr)) {
          streak++;
          curr.setDate(curr.getDate() - 1);
        } else {
          break;
        }
      } else {
        break;
      }
    }
    return streak;
  };

  const moodConfig = {
    excellent: { label: 'Sangat Baik', emoji: '😄', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', tcm: 'Shen Jing Sehat (Aktivitas Jantung Harmonis)' },
    good: { label: 'Baik & Tenang', emoji: '🙂', color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', tcm: 'Qi & Darah Seimbang' },
    neutral: { label: 'Biasa Saja', emoji: '😐', color: 'bg-slate-500/20 text-slate-300 border-slate-500/40', tcm: 'Kondisi Stabil' },
    sad: { label: 'Sedih / Murung', emoji: '😔', color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', tcm: 'Beban Paru-Paru (Fei Qi)' },
    anxious: { label: 'Cemas / Gelisah', emoji: '😰', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40', tcm: 'Disfungsi Jantung (Xin Shen)' },
    irritable: { label: 'Sensitif / Stres', emoji: '😠', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40', tcm: 'Stagnasi Qi Hati (Gan Stagnation)' },
  };

  const sleepConfig = {
    excellent: { label: 'Sangat Nyenyak', color: 'text-emerald-400' },
    good: { label: 'Nyenyak', color: 'text-indigo-400' },
    fair: { label: 'Cukup', color: 'text-amber-400' },
    poor: { label: 'Kurang Tidur', color: 'text-orange-400' },
    insomnia: { label: 'Sukar Tidur (Insomnia)', color: 'text-rose-400' },
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-950 via-[#111428] to-purple-950 border border-indigo-800/40 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <HeartPulse className="w-64 h-64 text-indigo-400" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-xs font-bold uppercase tracking-widest mb-3">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              TCM Daily Health Journal
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
              Check-In Kesehatan Harian
            </h1>
            <p className="text-indigo-300/70 text-xs sm:text-sm max-w-2xl mt-1">
              Catat suasana hati, kualitas tidur, dan tingkat vitalitas Qi setiap hari untuk memantau keseimbangan organ & meridian Anda.
            </p>
          </div>

          {/* Key Metrics */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#060813]/80 border border-indigo-900/60 rounded-2xl p-3 text-center">
              <div className="text-[10px] uppercase font-black text-indigo-400/70">Streak Hari</div>
              <div className="text-xl font-black text-amber-400 flex items-center justify-center gap-1 mt-0.5">
                <Award className="w-4 h-4" /> {calculateStreak()}
              </div>
            </div>

            <div className="bg-[#060813]/80 border border-indigo-900/60 rounded-2xl p-3 text-center">
              <div className="text-[10px] uppercase font-black text-indigo-400/70">Rata2 Qi (1-10)</div>
              <div className="text-xl font-black text-emerald-400 flex items-center justify-center gap-1 mt-0.5">
                <Zap className="w-4 h-4" /> {avgEnergy}
              </div>
            </div>

            <div className="bg-[#060813]/80 border border-indigo-900/60 rounded-2xl p-3 text-center">
              <div className="text-[10px] uppercase font-black text-indigo-400/70">Rata2 Tidur</div>
              <div className="text-xl font-black text-indigo-400 flex items-center justify-center gap-1 mt-0.5">
                <Moon className="w-4 h-4" /> {avgSleep}j
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-indigo-950 gap-2">
        <button
          onClick={() => setActiveTab('checkin')}
          className={`px-5 py-3 text-xs font-black uppercase tracking-widest border-b-2 flex items-center gap-2 transition-all ${activeTab === 'checkin' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-indigo-300/50 hover:text-indigo-200'}`}
        >
          <Calendar className="w-4 h-4" /> Input Hari Ini
        </button>
        <button
          onClick={() => setActiveTab('trends')}
          className={`px-5 py-3 text-xs font-black uppercase tracking-widest border-b-2 flex items-center gap-2 transition-all ${activeTab === 'trends' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-indigo-300/50 hover:text-indigo-200'}`}
        >
          <TrendingUp className="w-4 h-4" /> Grafik & Analisis Qi
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`px-5 py-3 text-xs font-black uppercase tracking-widest border-b-2 flex items-center gap-2 transition-all ${activeTab === 'history' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-indigo-300/50 hover:text-indigo-200'}`}
        >
          <History className="w-4 h-4" /> Riwayat Log ({checkIns.length})
        </button>
      </div>

      {/* TAB 1: FORM INPUT */}
      {activeTab === 'checkin' && (
        <form onSubmit={handleSubmit} className="bg-[#111428] border border-indigo-900/40 rounded-3xl p-6 shadow-xl space-y-6">
          
          {/* Date Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-indigo-900/40">
            <div>
              <h2 className="text-base font-black text-white uppercase tracking-wide flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-400" /> Pilih Tanggal Check-In
              </h2>
              <p className="text-xs text-indigo-300/60">Anda dapat mencatat untuk hari ini atau mengedit catatan tanggal sebelumnya.</p>
            </div>
            <input 
              type="date" 
              value={date} 
              onChange={(e) => setDate(e.target.value)}
              className="bg-[#060813] border border-indigo-800/60 rounded-2xl px-4 py-2.5 text-white text-sm focus:border-indigo-500 outline-none"
            />
          </div>

          {/* Mood Selection */}
          <div className="space-y-3">
            <label className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-2">
              <Smile className="w-4 h-4 text-amber-400" /> Suasana Hati & Emosi Utama (Shen)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {(Object.keys(moodConfig) as Array<keyof typeof moodConfig>).map((mKey) => {
                const conf = moodConfig[mKey];
                const isSelected = mood === mKey;
                return (
                  <button
                    type="button"
                    key={mKey}
                    onClick={() => setMood(mKey)}
                    className={`p-3.5 rounded-2xl border text-center transition-all duration-200 flex flex-col items-center gap-1.5 ${isSelected ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-900/50 scale-[1.02]' : 'bg-[#060813] border-indigo-950 text-indigo-300/70 hover:border-indigo-800'}`}
                  >
                    <span className="text-2xl">{conf.emoji}</span>
                    <span className="text-xs font-bold leading-tight">{conf.label}</span>
                  </button>
                );
              })}
            </div>
            {/* TCM Mood Insight */}
            <div className="p-3 bg-indigo-950/40 border border-indigo-900/50 rounded-2xl text-[11px] text-indigo-300/80 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
              <span><strong>Implikasi TCM:</strong> {moodConfig[mood].tcm}</span>
            </div>
          </div>

          {/* Sleep Quality & Hours */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            
            <div className="space-y-3">
              <label className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-2">
                <Moon className="w-4 h-4 text-indigo-400" /> Kualitas Tidur Malam
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(Object.keys(sleepConfig) as Array<keyof typeof sleepConfig>).map((sq) => {
                  const conf = sleepConfig[sq];
                  const isSelected = sleepQuality === sq;
                  return (
                    <button
                      type="button"
                      key={sq}
                      onClick={() => setSleepQuality(sq)}
                      className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all flex items-center justify-between ${isSelected ? 'bg-indigo-600 text-white border-indigo-400 shadow-md' : 'bg-[#060813] border-indigo-950 text-indigo-300/70 hover:border-indigo-800'}`}
                    >
                      <span>{conf.label}</span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-6 bg-[#060813]/60 border border-indigo-950 p-5 rounded-2xl flex flex-col justify-between">
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-black uppercase tracking-wider text-indigo-300">Durasi Tidur</label>
                  <span className="text-sm font-black text-indigo-400 bg-indigo-950 px-3 py-1 rounded-full border border-indigo-800/60">
                    {sleepHours} Jam
                  </span>
                </div>
                <input 
                  type="range" 
                  min="2" 
                  max="12" 
                  step="0.5" 
                  value={sleepHours}
                  onChange={(e) => setSleepHours(parseFloat(e.target.value))}
                  className="w-full accent-indigo-500 bg-indigo-950 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-indigo-400/50">
                  <span>2 Jam</span>
                  <span>7-8 Jam (Ideal)</span>
                  <span>12 Jam</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-black uppercase tracking-wider text-indigo-300">Tingkat Energi Qi (1 - 10)</label>
                  <span className="text-sm font-black text-emerald-400 bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-800/60">
                    {energyLevel} / 10
                  </span>
                </div>
                <input 
                  type="range" 
                  min="1" 
                  max="10" 
                  step="1" 
                  value={energyLevel}
                  onChange={(e) => setEnergyLevel(parseInt(e.target.value))}
                  className="w-full accent-emerald-500 bg-indigo-950 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-indigo-400/50">
                  <span>1 (Sangat Lelah)</span>
                  <span>5 (Sedang)</span>
                  <span>10 (Qi Melimpah)</span>
                </div>
              </div>

            </div>

          </div>

          {/* TCM Daily Signal Checkboxes */}
          <div className="space-y-3 pt-2">
            <label className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" /> Sinyal Fisik & Keluhan Harian
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {tcmSymptomOptions.map((sym) => {
                const isChecked = selectedSymptoms.includes(sym.id);
                return (
                  <button
                    type="button"
                    key={sym.id}
                    onClick={() => toggleSymptom(sym.id)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${isChecked ? 'bg-indigo-900/60 border-indigo-500 text-white' : 'bg-[#060813] border-indigo-950 text-indigo-300/60 hover:border-indigo-900'}`}
                  >
                    <div className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center shrink-0 ${isChecked ? 'bg-indigo-500 border-indigo-400 text-white' : 'border-indigo-800'}`}>
                      {isChecked && <CheckCircle2 className="w-3 h-3" />}
                    </div>
                    <div>
                      <div className="text-xs font-bold">{sym.label}</div>
                      <div className="text-[10px] text-indigo-400/60">{sym.organ}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Additional Notes */}
          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-400" /> Catatan Pola Makan, Herbal, atau Aktivitas
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Minum teh herbal krisan, olahraga ringan, makan makanan hangat..."
              className="w-full bg-[#060813] border border-indigo-900/60 rounded-2xl p-3.5 text-xs text-white placeholder-indigo-400/40 focus:border-indigo-500 outline-none resize-none"
            />
          </div>

          {/* Feedback & Actions */}
          {saveSuccess && (
            <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 rounded-2xl text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{saveSuccess}</span>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="px-8 py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-2xl shadow-xl shadow-indigo-950/60 uppercase tracking-widest text-xs flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSaving ? 'Simpan...' : 'Simpan Check-In Hari Ini'}</span>
            </button>
          </div>

        </form>
      )}

      {/* TAB 2: TRENDS & ANALYTICS */}
      {activeTab === 'trends' && (
        <div className="space-y-6">
          
          <div className="bg-[#111428] border border-indigo-900/40 rounded-3xl p-6 shadow-xl space-y-6">
            <div className="flex items-center justify-between border-b border-indigo-900/40 pb-4">
              <div>
                <h2 className="text-base font-black text-white uppercase tracking-wide flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-indigo-400" /> Tren Vitalitas Qi & Durasi Tidur
                </h2>
                <p className="text-xs text-indigo-300/60">Grafik visual dinamika energi dan kualitas istirahat dari catatan harian Anda.</p>
              </div>
            </div>

            {checkIns.length === 0 ? (
              <div className="text-center py-12 text-indigo-300/50 space-y-3">
                <Activity className="w-12 h-12 mx-auto text-indigo-400/30" />
                <p className="text-sm font-semibold">Belum ada data jurnal kesehatan. Silakan lakukan check-in harian terlebih dahulu.</p>
              </div>
            ) : (
              <div className="space-y-8">
                
                {/* Visual Bar Chart for Energy Levels */}
                <div className="space-y-3">
                  <div className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center justify-between">
                    <span>Tingkat Energi Qi (7 Entries Terakhir)</span>
                    <span className="text-emerald-400 text-[10px]">Skala 1 - 10</span>
                  </div>
                  <div className="grid grid-cols-7 gap-2 items-end h-40 bg-[#060813] border border-indigo-950 p-4 rounded-2xl">
                    {[...checkIns].slice(0, 7).reverse().map((c, idx) => {
                      const heightPercent = Math.max(10, (c.energyLevel / 10) * 100);
                      return (
                        <div key={c.id || idx} className="flex flex-col items-center gap-1.5 h-full justify-end">
                          <span className="text-[10px] font-black text-emerald-400">{c.energyLevel}</span>
                          <div 
                            style={{ height: `${heightPercent}%` }} 
                            className="w-full bg-gradient-to-t from-emerald-600 to-emerald-400 rounded-t-lg transition-all hover:brightness-125" 
                          />
                          <span className="text-[9px] font-mono text-indigo-300/60 truncate w-full text-center">
                            {c.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Sleep Hours Chart */}
                <div className="space-y-3">
                  <div className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center justify-between">
                    <span>Durasi Tidur Malam (Jam)</span>
                    <span className="text-indigo-400 text-[10px]">Target 7-8 Jam</span>
                  </div>
                  <div className="grid grid-cols-7 gap-2 items-end h-40 bg-[#060813] border border-indigo-950 p-4 rounded-2xl">
                    {[...checkIns].slice(0, 7).reverse().map((c, idx) => {
                      const heightPercent = Math.min(100, Math.max(10, (c.sleepHours / 12) * 100));
                      return (
                        <div key={c.id || idx} className="flex flex-col items-center gap-1.5 h-full justify-end">
                          <span className="text-[10px] font-black text-indigo-400">{c.sleepHours}j</span>
                          <div 
                            style={{ height: `${heightPercent}%` }} 
                            className="w-full bg-gradient-to-t from-indigo-700 to-indigo-400 rounded-t-lg transition-all hover:brightness-125" 
                          />
                          <span className="text-[9px] font-mono text-indigo-300/60 truncate w-full text-center">
                            {c.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* TCM Advisory Card */}
                <div className="p-5 bg-gradient-to-r from-indigo-950/80 to-purple-950/80 border border-indigo-800/50 rounded-2xl space-y-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4" /> Rekomendasi Pemeliharaan Diri (TCM Self-Care Advisory)
                  </h3>
                  <p className="text-xs text-indigo-200/80 leading-relaxed">
                    {parseFloat(avgEnergy) < 6 ? (
                      'Berdasarkan catatan energi Anda yang cenderung rendah (< 6/10), disarankan untuk memperkuat Qi Limpa (Pi Qi) dengan makanan bergizi hangat (seperti sup jahe atau bubur herbal) serta melakukan penekanan titik akupresur Zusanli (ST-36).'
                    ) : parseFloat(avgSleep) < 6.5 ? (
                      'Durasi tidur harian rata-rata di bawah 6.5 jam dapat menguras Yin Ginjal dan Darah Jantung. Pertimbangkan untuk meminum teh chamomile/krisan dan menghindari paparan layar sebelum tidur.'
                    ) : (
                      'Pola keseimbangan vitalitas dan tidur Anda berada dalam kondisi relatif baik. Pertahankan keteraturan jam istirahat dan nutrisi seimbang untuk menjaga keharmonisan Yin-Yang tubuh.'
                    )}
                  </p>
                </div>

              </div>
            )}

          </div>

        </div>
      )}

      {/* TAB 3: HISTORY LOG TABLE */}
      {activeTab === 'history' && (
        <div className="bg-[#111428] border border-indigo-900/40 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-indigo-900/40 pb-4">
            <h2 className="text-base font-black text-white uppercase tracking-wide flex items-center gap-2">
              <History className="w-5 h-5 text-indigo-400" /> Catatan Riwayat Check-In
            </h2>
            <span className="text-xs text-indigo-300/60 font-medium">Total: {checkIns.length} Catatan</span>
          </div>

          {checkIns.length === 0 ? (
            <div className="text-center py-12 text-indigo-300/50">
              Belum ada riwayat check-in tersimpan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-indigo-950 text-indigo-300/60 uppercase font-black tracking-wider text-[10px]">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Suasana Hati</th>
                    <th className="py-3 px-4">Kualitas Tidur</th>
                    <th className="py-3 px-4">Qi Energi</th>
                    <th className="py-3 px-4">Sinyal Fisik</th>
                    <th className="py-3 px-4">Catatan</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-950/60 text-indigo-200">
                  {checkIns.map((item) => (
                    <tr key={item.id} className="hover:bg-indigo-950/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-white whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-950 border border-indigo-800/60 text-indigo-300 font-bold text-[11px]">
                          {moodConfig[item.mood]?.emoji || '🙂'} {moodConfig[item.mood]?.label || item.mood}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-indigo-300">
                          {sleepConfig[item.sleepQuality]?.label || item.sleepQuality} ({item.sleepHours}j)
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-black text-emerald-400">
                        {item.energyLevel} / 10
                      </td>
                      <td className="py-3.5 px-4">
                        {item.tcmSymptoms && item.tcmSymptoms.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {item.tcmSymptoms.map(s => (
                              <span key={s} className="px-2 py-0.5 rounded-md bg-indigo-950/80 border border-indigo-900 text-[10px] text-indigo-300">
                                {tcmSymptomOptions.find(opt => opt.id === s)?.label || s}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-indigo-400/40 text-[10px]">Tidak ada</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-indigo-300/70 max-w-xs truncate">
                        {item.notes || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-2 text-rose-400/70 hover:text-rose-300 hover:bg-rose-950/50 rounded-xl transition-all"
                          title="Hapus Catatan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </div>
      )}

    </div>
  );
};

export default DailyHealthCheckInPanel;
